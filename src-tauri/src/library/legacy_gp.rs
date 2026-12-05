use encoding_rs::{BIG5, GB18030};

// GP3/4/5 do not declare a text encoding. alphaTab and the Rust parser both
// expose those bytes as Latin-1, which turns Chinese track names into mojibake.
// This is the same heuristic the Electron main process used: recover the bytes,
// try GB18030 and Big5, and keep the decode with the most plausible Chinese.
const LEGACY_GP_HINTS: &str = "主旋律旋律伴奏吉他贝斯鼓钢琴电子木电节奏独奏前奏间奏尾奏华彩混音打击乐键盘弦背景音轨人声演唱和声效果器合成器民谣古典摇滚流行爵士蓝调金属朋克乡村雷鬼灵魂福音放克迪斯科舞曲说唱嘻哈电音氛围管风琴口琴小提琴大提琴贝司架子鼓手鼓铃鼓沙锤三角铁电钢琴合成贝斯木吉他电吉他原声吉他失真吉他清音吉他节奏吉他主音吉他分解和弦扫弦拨弦指弹拨片泛音滑音推弦揉弦颤音摇把哇音合唱延迟混响失真过载法兹均衡压缩限幅降噪鼓组音效打击板電子琴鍵盤貝斯鼓聲樂器弦樂團鋼琴電吉他木吉他節奏獨奏華彩混音打擊樂背景音樂音軌人聲演唱和聲效果器合成器旋律伴奏主旋律搖滾爵士藍調金屬朋克鄉村靈魂福音放克迪斯可舞曲說唱嘻哈氛圍口琴小提琴大提琴貝司架子鼓手鼓鈴鼓沙錘三角鐵電鋼琴合成貝斯原聲吉他失真吉他清音吉他節奏吉他主音吉他分解和弦掃弦撥弦指彈撥片泛音滑音推弦揉弦顫音合唱延遲混響失真過載法茲均衡壓縮限幅降噪鼓組音效";

fn looks_like_legacy_mojibake(value: &str) -> bool {
    if value.is_empty() {
        return false;
    }
    let mut high = false;
    for character in value.chars() {
        let code = character as u32;
        if code > 0xff {
            return false;
        }
        if code >= 0x80 {
            high = true;
        }
    }
    high
}

fn legacy_bytes(value: &str) -> Option<Vec<u8>> {
    let mut bytes = Vec::with_capacity(value.len());
    for character in value.chars() {
        let code = character as u32;
        if code > 0xff {
            return None;
        }
        bytes.push(code as u8);
    }
    Some(bytes)
}

fn score_decoding(value: &str) -> i32 {
    let mut score = 0;
    for character in value.chars() {
        if LEGACY_GP_HINTS.contains(character) {
            score += 3;
        } else if character == '\u{FFFD}' {
            score -= 10;
        } else if (character as u32) < 0x20 {
            score -= 5;
        } else if ('\u{4e00}'..='\u{9fff}').contains(&character) {
            score += 1;
        }
    }
    score
}

pub fn repair_legacy(value: &str) -> String {
    if !looks_like_legacy_mojibake(value) {
        return value.to_string();
    }
    let Some(bytes) = legacy_bytes(value) else {
        return value.to_string();
    };

    let mut best: Option<(i32, String)> = None;
    for encoding in [GB18030, BIG5] {
        let Some(decoded) = encoding.decode_without_bom_handling_and_without_replacement(&bytes)
        else {
            continue;
        };
        let score = score_decoding(&decoded);
        if best
            .as_ref()
            .map(|(best_score, _)| score > *best_score)
            .unwrap_or(true)
        {
            best = Some((score, decoded.into_owned()));
        }
    }

    match best {
        Some((score, decoded)) if score >= 3 => decoded,
        _ => value.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn leaves_ascii_alone() {
        assert_eq!(repair_legacy("Steel Guitar"), "Steel Guitar");
    }

    #[test]
    fn repairs_gbk_track_names() {
        // "主旋律" encoded as GBK, then exposed as Latin-1 code points.
        let mojibake = "\u{00d6}\u{00f7}\u{00d0}\u{00fd}\u{00c2}\u{00c9}";
        assert_eq!(repair_legacy(mojibake), "主旋律");
    }
}
