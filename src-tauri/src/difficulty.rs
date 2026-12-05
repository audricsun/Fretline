#[derive(Debug, Clone, Copy, Default)]
pub struct DifficultyStats {
    pub note_count: usize,
    pub event_count: usize,
    pub chord_event_count: usize,
    pub total_chord_notes: usize,
    pub duration_seconds: f64,
}

#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Default)]
pub struct DifficultyResult {
    pub stars: u8,
    pub score: u32,
    pub notes_per_minute: f64,
    pub chords_per_minute: f64,
    pub average_chord_size: f64,
    pub chord_share: f64,
}

fn clamp01(value: f64) -> f64 {
    value.clamp(0.0, 1.0)
}

fn stars_for_score(score: u32) -> u8 {
    if score < 20 {
        1
    } else if score < 40 {
        2
    } else if score < 60 {
        3
    } else if score < 80 {
        4
    } else {
        5
    }
}

pub fn compute_difficulty(stats: DifficultyStats) -> DifficultyResult {
    let minutes = stats.duration_seconds.max(1.0) / 60.0;
    let notes_per_minute = stats.note_count as f64 / minutes;
    let chords_per_minute = stats.chord_event_count as f64 / minutes;
    let average_chord_size = if stats.chord_event_count > 0 {
        stats.total_chord_notes as f64 / stats.chord_event_count as f64
    } else {
        0.0
    };
    let chord_share = if stats.event_count > 0 {
        stats.chord_event_count as f64 / stats.event_count as f64
    } else {
        0.0
    };

    let note_component = 80.0 * clamp01(notes_per_minute / 360.0);
    let chord_component = 10.0 * clamp01(chords_per_minute / 100.0);
    let size_component = 6.0 * clamp01((average_chord_size - 2.0) / 4.0);
    let share_component = 4.0 * clamp01(chord_share / 0.8);
    let score =
        (note_component + chord_component + size_component + share_component).round() as u32;

    DifficultyResult {
        stars: stars_for_score(score),
        score,
        notes_per_minute: (notes_per_minute * 10.0).round() / 10.0,
        chords_per_minute: (chords_per_minute * 10.0).round() / 10.0,
        average_chord_size: (average_chord_size * 10.0).round() / 10.0,
        chord_share: (chord_share * 100.0).round() / 100.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_piece_is_star_one() {
        assert_eq!(compute_difficulty(DifficultyStats::default()).stars, 1);
    }

    #[test]
    fn dense_chords_are_harder() {
        let easy = compute_difficulty(DifficultyStats {
            note_count: 60,
            event_count: 60,
            duration_seconds: 60.0,
            ..Default::default()
        });
        let hard = compute_difficulty(DifficultyStats {
            note_count: 900,
            event_count: 300,
            chord_event_count: 200,
            total_chord_notes: 900,
            duration_seconds: 60.0,
        });
        assert!(hard.stars > easy.stars);
    }
}
