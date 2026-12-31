# The AI looks at the finished short (2026-12-27)

The quality report reads the plan, not the picture. It said "18/18 all good" for videos with text over text, a statue in a
lake video and a wrong number. Now one Gemini Flash-Lite request looks at up to 16 frames of the finished short.

1. **Which frames:** frame 1, up to 4 moments with big text, and pictures (the first 8 seconds first).
2. **What counts:** text drawn over text, a clearly wrong picture, a number that differs from the facts and the voice.
3. **A fault is found:** the wrong picture or the extra text is taken out and the video is rendered once more.
   The picture before it stays longer. No new picture search.
4. **It looks again.** Still a fault: the video is **held back**, not on the Ready page, and the reason is saved.

| Case | What happens |
| --- | --- |
| The AI is busy or gives no answer | The video is kept; the log says `unchecked` |
| Nothing can be taken out (the hook text) | Held only when both looks saw the same fault |
| One language is held | The other one is still on the Ready page, with a note that says why one is missing |
| Both are held | The story is Failed ("Try again" makes it again); its place in the day's 2 stories is given back |
| Your own pictures, real photos of a person | Never called wrong |

Cost: $0. 1 request per video, 2 when it sees a fault. They count for Flash-Lite, not for the 20 Flash requests the scripts need.
A second render takes a few minutes more.

Only normal shorts. The weekly full video and news videos are not looked at (16 frames say little about 5 minutes).

What to look for in the night log: `[video check] ne: ok`, `fixed · taken out: ...`, `held · ...`, `unchecked`.

Code: `packages/video/src/video-check.ts`, `apps/worker/src/held.ts`.

## Stronger since 2026-12-31

The first two videos from locked scripts passed as "ok" with **a skull bottle** in a video about cooking oil and **horses** where the
line was about chauri. The owner's eyes found them. Now:

- Every picture is looked at (it was 8 frames, 4 of them kept for texts), each one once.
- The AI first writes what each photo really shows, then judges. The log line `[video check] saw: ...` keeps it.
- For a locked script it reads the approved picture plan of that line, with its "Not ..." words.
- Skulls, poison signs, blood and dead animals are a fault here, and also when a picture is chosen.

Still one request per look. It can still miss something: look at a video yourself before you post it.

## Switch (GitHub Actions variable `VIDEO_CHECK`)

- empty = as above
- `warn` = only write in the log what it sees; nothing is changed or held. Use this if it holds back good videos.
- `off` = it does not look
