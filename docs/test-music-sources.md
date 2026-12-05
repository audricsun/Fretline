# Guitar Pro and MIDI test sources

Public repositories with enough Guitar Pro and MIDI material to exercise Fretline's
import, arrangement and difficulty code. Nothing here is bundled with the app; these
are places to download sample pieces into a local library folder.

All file counts were checked against each repository's default branch with the GitHub
tree API on 2026-12-05. Counts will drift as repositories change.

## Guitar Pro collections

| Repository                                                                                                        |  Files | Notes                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------- | -----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`YetAnotherMorty/Guitar-Pro-Tabs`](https://github.com/YetAnotherMorty/Guitar-Pro-Tabs)                           | 52,553 | Largest collection found. 26,281 `.gp3`, 26,164 `.gp4`, 69 `.gp5`, 39 `.gtp`; about 113 MB. Artist-first layout: `Guitar Pro Tabs/<letter>/<artist>/`. Includes romanized Chinese artists such as `Chow, Jay`, `Mayday` and `Cheung, Jacky`. No declared license. |
| [`vanchester/Guitar-Pro-tabulatures-collection`](https://github.com/vanchester/Guitar-Pro-tabulatures-collection) |  3,933 | Russian/mixed collection from 2013. Also contains one MIDI file. No declared license.                                                                                                                                                                             |
| [`wx405557858/GTPDataset`](https://github.com/wx405557858/GTPDataset)                                             |  4,697 | Chinese pop dataset used for the original Guitar Pro import testing. Mostly `.gp3`/`.gp4`/`.gp5`.                                                                                                                                                                 |
| [`Daanikus/guitar-pro-tabs`](https://github.com/Daanikus/guitar-pro-tabs)                                         |    978 | All `.gp5`, mostly rock and metal riffs. Also five MIDI files.                                                                                                                                                                                                    |
| [`AlexMi-Ha/GuitarTabs`](https://github.com/AlexMi-Ha/GuitarTabs)                                                 |     82 | Song-name files such as `ACDC - Thunderstruck.gp5`. Nine MIDI files.                                                                                                                                                                                              |
| [`xenosyntaxerror/guitarprotabs`](https://github.com/xenosyntaxerror/guitarprotabs)                               |     77 | Personal stash of `.gp` files.                                                                                                                                                                                                                                    |
| [`MoscatoMao/GuitarMusicScore`](https://github.com/MoscatoMao/GuitarMusicScore)                                   |     40 | Chinese pop in GP6 `.gpx` form. Useful for the `.gpx` import path.                                                                                                                                                                                                |
| [`gbartolini/guitar-pro-exercises`](https://github.com/gbartolini/guitar-pro-exercises)                           |     24 | Short exercises and harmony studies.                                                                                                                                                                                                                              |
| [`jwerle/compositions`](https://github.com/jwerle/compositions)                                                   |     18 | Original compositions, plus 12 matching MIDI files.                                                                                                                                                                                                               |
| [`marcoc2/guitar-pro-tabs`](https://github.com/marcoc2/guitar-pro-tabs)                                           |      8 | Drum patterns in Guitar Pro format.                                                                                                                                                                                                                               |
| [`Harrykjg-physics/GuitarProtabs`](https://github.com/Harrykjg-physics/GuitarProtabs)                             |      7 | Indie and Chinese singer-songwriter transcriptions.                                                                                                                                                                                                               |
| [`ylxy123/gtp-Guitar-Tabs`](https://github.com/ylxy123/gtp-Guitar-Tabs)                                           |      7 | Small Chinese-language `.gp` set.                                                                                                                                                                                                                                 |
| [`debugyes/GTP`](https://github.com/debugyes/GTP)                                                                 |      4 | Mixed `.gp`, `.gp5` and `.gpx` files.                                                                                                                                                                                                                             |
| [`xigaomeicun/GuitarPro-tablature`](https://github.com/xigaomeicun/GuitarPro-tablature)                           |      3 | Hand-checked Chinese `.gp` files.                                                                                                                                                                                                                                 |
| [`tablatures/tablatures`](https://github.com/tablatures/tablatures)                                               |     20 | Not a music collection: renderer test fixtures covering edge cases. Useful as parser regression material.                                                                                                                                                         |

## MIDI collections

| Repository                                                                                                    |   Files | Notes                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------- | ------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`midicn/midi-library`](https://github.com/midicn/midi-library)                                               | 133,667 | Published as release ZIPs, not tracked in git. `main` (79,216 tracks, about 370 MB), `piano-special` (34,869, about 319 MB), `study` (19,582, about 57 MB) and `meta` (catalog and indexes). `study` includes 10,473 Chinese folk songs. Per-track license tiers and source provenance. |
| [`ryohey/lakh-midi`](https://github.com/ryohey/lakh-midi)                                                     |  17,256 | Clean Lakh MIDI subset, browsable as `clean_midi/<artist>/<song>.mid`.                                                                                                                                                                                                                  |
| [`imsparsh/Lakh-MIDI-Dataset-Clean`](https://github.com/imsparsh/Lakh-MIDI-Dataset-Clean)                     |  17,232 | Alternate mirror of the clean Lakh subset.                                                                                                                                                                                                                                              |
| [`chelate1118/piano-e-competition-midi-files`](https://github.com/chelate1118/piano-e-competition-midi-files) |   5,460 | Classical piano competition performances, organized by year.                                                                                                                                                                                                                            |
| [`AyHa1810/touhou-midi-collection`](https://github.com/AyHa1810/touhou-midi-collection)                       |   1,305 | Touhou game music.                                                                                                                                                                                                                                                                      |
| [`lukethemaker/MIDI-Collection`](https://github.com/lukethemaker/MIDI-Collection)                             |     298 | Rock/pop songs, including full-album folders.                                                                                                                                                                                                                                           |
| [`andy-yangz/midi_lyric_corpus`](https://github.com/andy-yangz/midi_lyric_corpus)                             |     250 | Chinese songs with matching lyric text. Good for Chinese-content testing.                                                                                                                                                                                                               |
| [`gujingyun/delta-melodica`](https://github.com/gujingyun/delta-melodica)                                     |       5 | Chinese songs such as `当年情`, inside a larger app repository.                                                                                                                                                                                                                         |

## Catalogs and external archives

These repositories do not contain the files directly, but point at larger archives:

- [`jrg94/midi-collection`](https://github.com/jrg94/midi-collection) links to a
  130,000-file MIDI archive and an 800,000-file percussion archive on Mega.
- [`wyhlovecpp/Chinese-Songs-Midi-Dataset`](https://github.com/wyhlovecpp/Chinese-Songs-Midi-Dataset)
  describes roughly 3,000 Chinese MIDIs but ships no files; the author asks to be
  contacted.
- [`asigalov61/Tegridy-MIDI-Dataset`](https://github.com/asigalov61/Tegridy-MIDI-Dataset)
  and [`asigalov61/galaxymidi`](https://github.com/asigalov61/galaxymidi) document
  multi-million-file MIDI corpora distributed outside GitHub.
- [`Metacreation-Lab/MetaMIDI-Dataset`](https://github.com/Metacreation-Lab/MetaMIDI-Dataset)
  documents 436,631 MIDIs with metadata, downloaded separately.
- [`albertmeronyo/MIDI-sources`](https://github.com/albertmeronyo/MIDI-sources) is a
  maintained index of MIDI sources around the web.

## Fetching files

Download a single file by URL-encoding its path:

```bash
# Example: one Jay Chou piece from the large Guitar Pro collection
path="Guitar Pro Tabs/C/Chow, Jay/Chow, Jay - Jian Dan Ai (Simple Love).gp4"
encoded=$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$path")
curl -L "https://raw.githubusercontent.com/YetAnotherMorty/Guitar-Pro-Tabs/main/$encoded" \
  -o "$HOME/Documents/Fretline/Chow, Jay - Jian Dan Ai.gp4"
```

For a large collection, use a sparse checkout instead of cloning everything:

```bash
git clone --depth 1 --filter=blob:none --sparse \
  https://github.com/YetAnotherMorty/Guitar-Pro-Tabs
cd Guitar-Pro-Tabs
git sparse-checkout set "Guitar Pro Tabs/C/Chow, Jay"
```

For the `midicn` library, download a release asset:

```bash
gh release download v1.23 -R midicn/midi-library -p 'midicn-lib-v1.23-study.zip'
```

## Licensing

Most Guitar Pro collections are third-party fan transcriptions with no declared
license. Keep them for personal practice and local testing, and do not commit or
redistribute them with Fretline.

MIDI licensing varies by source:

- `midicn/midi-library` marks every track with a tier: C1 commercial use, C2
  non-commercial, or C3 study/research only. Some sources add their own terms, such
  as the `thesession` no-LLM clause.
- Lakh-derived repositories follow the Lakh MIDI Dataset terms.
- The `asigalov61` corpora are released under CC BY-NC-SA 4.0.

Read the source repository's license before using a file in anything beyond local
testing.
