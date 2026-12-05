use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::path::Path;

use anyhow::{anyhow, Result};
use midly::{MetaMessage, MidiMessage, Smf, Timing, TrackEventKind};

use crate::difficulty::{compute_difficulty, DifficultyStats};
use crate::model::FileInspection;

const GP_KEY_NAMES: [&str; 15] = [
    "Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#",
];

#[derive(Default)]
struct DifficultyGroups {
    groups: BTreeMap<u64, BTreeSet<u8>>,
    first_tick: Option<u64>,
    last_tick: u64,
}

impl DifficultyGroups {
    fn add(&mut self, tick: u64, midi: u8, end_tick: u64) {
        self.groups.entry(tick).or_default().insert(midi);
        self.first_tick = Some(self.first_tick.map_or(tick, |first| first.min(tick)));
        self.last_tick = self.last_tick.max(end_tick);
    }
}

fn key_name(sharps: i8, minor: bool) -> Option<String> {
    let index = sharps + 7;
    let name = GP_KEY_NAMES.get(index as usize)?;
    Some(if minor {
        format!("{name} minor")
    } else {
        name.to_string()
    })
}

pub fn inspect_midi(path: &Path) -> Result<FileInspection> {
    let data = std::fs::read(path)?;
    let smf = Smf::parse(&data).map_err(|error| anyhow!("could not parse MIDI: {error}"))?;

    let ppq = match smf.header.timing {
        Timing::Metrical(ppq) => ppq.as_int() as f64,
        Timing::Timecode(_, _) => 480.0,
    };
    let ppq = if ppq > 0.0 { ppq } else { 480.0 };
    let grid = ((ppq / 4.0).round() as u64).max(1);

    let mut tempo_micros: Option<u32> = None;
    let mut key_signature: Option<(i8, bool)> = None;
    let mut time_signature: Option<(u8, u8)> = None;
    let mut total_note_count = 0usize;
    let mut has_piano = false;
    let mut has_guitar = false;
    let mut max_tick = 0u64;
    let mut difficulty = DifficultyGroups::default();

    for track in &smf.tracks {
        let mut tick = 0u64;
        let mut active: HashMap<(u8, u8), u64> = HashMap::new();
        let mut track_note_count = 0usize;
        let mut programs: HashSet<u8> = HashSet::new();
        let mut track_channels: HashSet<u8> = HashSet::new();

        for event in track {
            tick += event.delta.as_int() as u64;
            max_tick = max_tick.max(tick);

            match event.kind {
                TrackEventKind::Midi { channel, message } => {
                    let channel = channel.as_int();
                    match message {
                        MidiMessage::NoteOn { key, vel } => {
                            let key = key.as_int();
                            track_channels.insert(channel);
                            if vel.as_int() == 0 {
                                if let Some(start) = active.remove(&(channel, key)) {
                                    let end_tick = tick
                                        + ((tick.saturating_sub(start) as f64 / grid as f64).round()
                                            as u64)
                                            .max(1)
                                            * grid;
                                    if channel != 9 {
                                        difficulty.add(
                                            (start as f64 / grid as f64).round() as u64 * grid,
                                            key,
                                            end_tick,
                                        );
                                    }
                                }
                            } else {
                                track_note_count += 1;
                                total_note_count += 1;
                                active.insert((channel, key), tick);
                            }
                        }
                        MidiMessage::NoteOff { key, .. } => {
                            let key = key.as_int();
                            if let Some(start) = active.remove(&(channel, key)) {
                                let end_tick = tick
                                    + ((tick.saturating_sub(start) as f64 / grid as f64).round()
                                        as u64)
                                        .max(1)
                                        * grid;
                                if channel != 9 {
                                    difficulty.add(
                                        (start as f64 / grid as f64).round() as u64 * grid,
                                        key,
                                        end_tick,
                                    );
                                }
                            }
                        }
                        MidiMessage::ProgramChange { program } => {
                            programs.insert(program.as_int());
                        }
                        _ => {}
                    }
                }
                TrackEventKind::Meta(meta) => match meta {
                    MetaMessage::Tempo(micros) => {
                        if tempo_micros.is_none() {
                            tempo_micros = Some(micros.as_int());
                        }
                    }
                    MetaMessage::KeySignature(sharps, minor) => {
                        if key_signature.is_none() {
                            key_signature = Some((sharps, minor));
                        }
                    }
                    MetaMessage::TimeSignature(numerator, denominator, _, _)
                        if time_signature.is_none() =>
                    {
                        time_signature = Some((numerator, denominator));
                    }
                    _ => {}
                },
                _ => {}
            }
        }

        for ((channel, key), start) in active {
            let end_tick = tick
                + ((tick.saturating_sub(start) as f64 / grid as f64).round() as u64).max(1) * grid;
            if channel != 9 {
                difficulty.add(
                    (start as f64 / grid as f64).round() as u64 * grid,
                    key,
                    end_tick,
                );
            }
        }

        if !track_channels.contains(&9) && track_note_count > 0 {
            if programs.iter().any(|program| *program <= 7) {
                has_piano = true;
            }
            if programs.iter().any(|program| (24..=31).contains(program)) {
                has_guitar = true;
            }
        }
    }

    if total_note_count == 0 {
        return Err(anyhow!("This MIDI file has no notes in it."));
    }

    let bpm = tempo_micros
        .map(|micros| 60_000_000.0 / micros as f64)
        .unwrap_or(120.0);
    let duration = (max_tick as f64 / ppq) * (60.0 / bpm);

    let mut note_count = 0usize;
    let mut chord_event_count = 0usize;
    let mut total_chord_notes = 0usize;
    for pitches in difficulty.groups.values() {
        note_count += pitches.len();
        if pitches.len() >= 2 {
            chord_event_count += 1;
            total_chord_notes += pitches.len();
        }
    }
    let first_tick = difficulty.first_tick.unwrap_or(0);
    let active_ticks = difficulty.last_tick.saturating_sub(first_tick);
    let difficulty_seconds = if active_ticks > 0 {
        (active_ticks as f64 / ppq) * (60.0 / bpm)
    } else {
        0.0
    };
    let difficulty_result = compute_difficulty(DifficultyStats {
        note_count,
        event_count: difficulty.groups.len(),
        chord_event_count,
        total_chord_notes,
        duration_seconds: difficulty_seconds,
    });

    let instrument_hint = match (has_piano, has_guitar) {
        (true, false) => Some("piano".to_string()),
        (false, true) => Some("guitar".to_string()),
        _ => None,
    };

    Ok(FileInspection {
        bpm: Some(bpm.round()),
        duration: Some((duration * 10.0).round() / 10.0),
        key: key_signature.and_then(|(sharps, minor)| key_name(sharps, minor)),
        time_signature: time_signature
            .map(|(numerator, denominator)| format!("{numerator}/{}", 1u16 << denominator)),
        note_count: Some(total_note_count),
        difficulty_stars: Some(difficulty_result.stars),
        has_position_info: Some(false),
        instrument_hint,
        format: Some("midi".to_string()),
        capo: None,
        track_name: None,
    })
}
