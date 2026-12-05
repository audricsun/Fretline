use std::path::Path;

use anyhow::{anyhow, Result};
use guitarpro::model::legacy::song::Song;

use crate::difficulty::{compute_difficulty, DifficultyStats};
use crate::library::legacy_gp::repair_legacy;
use crate::model::FileInspection;

const GP_KEY_NAMES: [&str; 15] = [
    "Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#",
];

fn key_name(key: i8, minor: bool) -> Option<String> {
    let index = key + 7;
    let name = GP_KEY_NAMES.get(index as usize)?;
    Some(if minor {
        format!("{name} minor")
    } else {
        name.to_string()
    })
}

/// The old GP3/4/5 formats do not have a reliable container signature beyond
/// the version string in the first bytes. Files are often renamed (a `.gp5`
/// file can contain a v4.06 stream), so trust the header first and the
/// extension only for the zipped GP6/GP7 formats.
fn detect_legacy_format(data: &[u8], extension: &str) -> &'static str {
    let header = String::from_utf8_lossy(&data[..data.len().min(40)]).to_lowercase();
    if header.contains("fichier guitar pro v3") {
        "gp3"
    } else if header.contains("fichier guitar pro v4") {
        "gp4"
    } else if header.contains("fichier guitar pro v5") {
        "gp5"
    } else if extension == "gpx" {
        "gpx"
    } else if extension == "gp" {
        "gp"
    } else {
        match extension {
            "gp3" => "gp3",
            "gp4" => "gp4",
            "gp5" => "gp5",
            "gpx" => "gpx",
            "gp" => "gp",
            _ => "unknown",
        }
    }
}

fn read_song(path: &Path, data: &[u8]) -> Result<Song> {
    let extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or_default()
        .to_lowercase();
    let format = detect_legacy_format(data, &extension);
    let mut song = Song::default();
    let result = match format {
        "gp3" => song.read_gp3(data),
        "gp4" => song.read_gp4(data),
        "gp5" => song.read_gp5(data),
        "gpx" => song.read_gpx(data),
        "gp" => song.read_gp(data),
        _ => return Err(anyhow!("unsupported Guitar Pro format")),
    };
    result.map_err(|error| anyhow!("could not parse Guitar Pro file: {error}"))?;
    Ok(song)
}

pub fn inspect_guitarpro(path: &Path, data: &[u8]) -> Result<FileInspection> {
    let song = read_song(path, data)?;
    let first_header = song
        .measure_headers
        .first()
        .ok_or_else(|| anyhow!("This Guitar Pro file has no bars."))?;

    let bpm = if song.tempo > 0 {
        song.tempo as f64
    } else {
        120.0
    };
    let time_signature = format!(
        "{}/{}",
        first_header.time_signature.numerator, first_header.time_signature.denominator.value
    );
    let key = key_name(song.key.key, song.key.is_minor);

    let mut note_count = 0usize;
    let mut event_count = 0usize;
    let mut chord_event_count = 0usize;
    let mut total_chord_notes = 0usize;
    let mut track_name = None;
    let mut has_position_info = false;
    let mut last_tick = 0i64;

    for track in &song.tracks {
        let mut track_notes = 0usize;
        let mut track_has_position_info = !track.gpif_diagrams.is_empty();
        for measure in &track.measures {
            last_tick = last_tick.max(measure.start);
            for voice in &measure.voices {
                for beat in &voice.beats {
                    if beat.effect.chord.is_some() {
                        track_has_position_info = true;
                    }
                    let notes = beat.notes.len();
                    if notes == 0 {
                        continue;
                    }
                    track_notes += notes;
                    event_count += 1;
                    if notes >= 2 {
                        chord_event_count += 1;
                        total_chord_notes += notes;
                    }
                }
            }
        }
        if track_notes > 0 {
            note_count = track_notes;
            track_name = Some(repair_legacy(&track.name));
            has_position_info = track_has_position_info;
            break;
        }
    }

    if note_count == 0 {
        return Err(anyhow!("This Guitar Pro file has no playable notes."));
    }

    // Guitar Pro files are stored on a 960-PPQ grid. Include one final measure
    // in the duration estimate; the full score gives the exact duration later.
    let duration = ((last_tick.max(0) as f64 / 960.0) + 4.0) * (60.0 / bpm);
    let difficulty = compute_difficulty(DifficultyStats {
        note_count,
        event_count,
        chord_event_count,
        total_chord_notes,
        duration_seconds: duration,
    });

    Ok(FileInspection {
        bpm: Some((bpm * 10.0).round() / 10.0),
        duration: Some((duration * 10.0).round() / 10.0),
        key,
        time_signature: Some(time_signature),
        note_count: Some(note_count),
        difficulty_stars: Some(difficulty.stars),
        has_position_info: Some(has_position_info),
        instrument_hint: Some("guitar".to_string()),
        format: Some("guitarPro".to_string()),
        capo: Some(0),
        track_name,
    })
}

#[cfg(test)]
mod tests {
    use super::detect_legacy_format;

    #[test]
    fn header_wins_over_a_renamed_extension() {
        assert_eq!(
            detect_legacy_format(b"\x18FICHIER GUITAR PRO v4.06", "gp5"),
            "gp4"
        );
        assert_eq!(
            detect_legacy_format(b"\x18FICHIER GUITAR PRO v3.00", "gp4"),
            "gp3"
        );
        assert_eq!(
            detect_legacy_format(b"\x18FICHIER GUITAR PRO v5.10", "gp3"),
            "gp5"
        );
    }

    #[test]
    fn zip_formats_use_the_extension() {
        assert_eq!(detect_legacy_format(b"PK\x03\x04", "gpx"), "gpx");
        assert_eq!(detect_legacy_format(b"PK\x03\x04", "gp"), "gp");
    }
}
