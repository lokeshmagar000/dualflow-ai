# Video style (V2)

Since this change, every new Short is made in **Style V2** (see the style guide in the project):

- **Hook on frame 1.** No logo intro. Big hook text slams in with a "hit" sound, then becomes a topic chip at the top.
- **Loop ending.** No "like and follow" card at the end. A small "Follow for more facts" pill shows in the middle instead, and the last line leads back into the first.
- **Sound.** Quiet music made by our own code (no copyright claims), which gets quieter while the voice talks, plus whoosh, pop, hit, ding and riser effects. Final loudness is -14 LUFS.
- **Text and cards.** Key words become marigold stickers with a camera "punch". Up to 3 cards per video: numbers count up, years roll like a car's distance meter, dates flip like a desk calendar, times turn the hands of a clock. Stickers, cards, the topic chip and the follow pill keep moving a little, so nothing on screen is frozen.
- **Variety.** A picture never stays more than about 3 seconds. Longer lines are cut into ~2 s pieces, and the extra pieces show other on-topic pictures from the research "b-roll" list (people, places, maps, culture of the same subject).
- **Always moving.** Photos slowly zoom and drift. Short video clips loop instead of stopping on their last frame.
- **Pace.** 30-45 second scripts, 120 ms between lines, a livelier voice style.
- **Picture check.** Gemini looks at every stock clip before we use it, and rejects clips that do not show what the narrator is talking about (for example another country's flag in a video about Nepal's flag). A wrong picture is never used. It also rejects "cut-out" pictures: one object on a plain white, black, green-screen or single-colour background, 3D renders, clip-art and text slides.

## Settings (all optional)

| Setting | Default | What it does |
| --- | --- | --- |
| `VIDEO_STYLE` | `v2` | `classic` = the older style (logo intro, title box, like & follow card) |
| `STOCK_VISION_CHECK` | `on` | `off` = no picture check (only stock tags are used) |
| `GEMINI_VISION_MODEL` | `gemini-flash-lite-latest` | Model for the picture check (Flash is the backup) |
| `MUSIC_VOLUME` | `0.28` | Music loudness when nobody talks (0 to 1) |
| `SCENE_GAP_MS` | `120` (V2), `400` (classic) | Silence between two lines |
| `GEMINI_TTS_STYLE` | energetic storyteller (V2) | How the Gemini voice speaks |

The picture check uses free Gemini requests (about one per picture). They are shown as `gemini-vision` on the Costs page and do not count against the script limit.

## See it

Content rules (Dec 2026): see [content-rules-v3.md](content-rules-v3.md) for the hook, picture, caption and thumbnail rules from the views report.

Run the **Style sample** workflow on the branch: it renders the same story in the old and the new style (English and Nepali) into `samples/style-v2/`.

## Cinematic documentary look (2026-11-30, default)

The owner's "Namaste Facts master prompt" on top of Style V2. `VIDEO_LOOK=v2` switches back to the plain V2 look.

| Prompt asks for | What the pipeline does now |
|---|---|
| Scene-by-scene visual plan | Research gives every scene a **shot type** (wide, close, macro, aerial, underwater, tracking, detail, map, archive) and the video one **colour grade** (wildlife, ocean, mountain, sky, history, culture, city, science). Scene lengths follow the narration. |
| Real footage, no random/AI images | Stock search asks for the shot type first ("snow leopard macro close up"). The picture check now also fails blurry, low-res, drawn or AI-made pictures and fake-looking animals. Sharper files are downloaded (a wide clip in a tall Short gets a 2.5K/4K file); blown-up clips lose points. Pexels photos come at our exact size. |
| No repeats, replace weak footage | An empty shot gets one more try with an unused on-topic b-roll idea; the same clip twice counts as empty; still empty = the shot before stays on longer (never a copy). |
| Camera moves | Push-in (close, macro, payoff), pull-out (wide), pans (aerial, tracking), rise (underwater), 2.5D dolly on photos (parallax feel), focus pull on macro/close shots. Smaller key-word punch, no shake. |
| Transitions from the story | Same subject = zoom; new idea = soft directional blur or cut; open loop / ending = whip; a year = warm light leak; big reveal = white flash + bass impact. |
| Colour grade | One grade per video (gentle contrast/saturation + soft-light tint). No crushed blacks, no HDR look. |
| Typography | English: Anton (hook), League Spartan ExtraBold (captions), Bebas Neue (labels). Nepali: Noto Sans Devanagari Black (hook), Mukta ExtraBold (captions). White text, yellow key words, red box for the reveal's key words, soft black shadow. Words pop in exactly when spoken. |
| Safe areas, never over a face | The picture check says where the subject is (top/middle/bottom); captions move away from it. Captions keep clear of the Shorts buttons on the right. |
| Sound design | Code-made (we own it): music lower (22%) and ducked, quiet ambience of the place (forest, ocean, wind, night, city), impact on the hook and the reveal, heartbeat before nature reveals, whoosh only on real movement, max 4 pops. Loudness -14 LUFS. |
| Branding | Logo badge at 70% size, 80% opacity. Navy / gold / white / red. |
| Export | 1080x1920, 30 fps, H.264 + AAC, no watermark, no black bars. |
| Final QC | 12 checks (hook, picture check share, repeats, empty/low-res/stuck scenes, broken characters, Devanagari, readability, transitions, music, **every number is in the researched facts**, logo size, ending). Saved as `Variant.style.qc` and printed in the log as `QC 11/12 · ...`. |

**Not possible for free (honest list):** real 4K wildlife footage (free stock has some HD/4K, but not BBC-level scenes of rare animals), true AI video generation (Veo/Runway/Kling cost about $0.10-0.50 per second), real underwater/macro footage of rare species, licensed music, and real motion tracking (we only fake parallax on photos).

Sample: GitHub Actions > Style sample > `cinematic` (snow leopard story, NE + EN, saved to `samples/cinematic/`).
