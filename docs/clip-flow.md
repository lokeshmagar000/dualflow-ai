# Clip flow: a moving clip is the base of a short

Owner's idea, 28 Dec 2026. No cost: the same photo sites, the same picture check, no new AI request for the script (the light model gets one
more small request for each base clip).

## What changes in a normal short

1. **The clip runs while the script stays on the subject.** Up to 4 long clips of the subject are searched. Each carries several
   lines (about 8 seconds in a row, 11 seconds in one video), in closer and wider views, then another clip has its turn. Stills of every
   clip are looked at once more, and only the part that really shows the subject is used.
2. **The script moves to another animal, place or thing: the picture changes to that one** on the spoken word, until the line ends
   (at most 4.5 seconds). Then the first clip goes on where it stopped.
   An animal's photo is checked as the tall cut the viewer will see, so its head is not cut off (one small request).
3. **The script names a person: their photo comes in a frame** over the running clip, for about 2 seconds.
4. **Numbers** keep their own cards, which land on the spoken number; the clip runs on behind them. A clip whose subject fills the
   picture is not used there when a wider one fits, so the number does not cover the face.
5. **The pace follows the line:** a hook cuts every 1.9 s and plays a little faster, the reveal stays calm and plays slower.

The script AI marks these words in `mentions` (same request as before). `trueMentions` drops a word the voice does not say.

## What stays as before

- Every clip and picture still passes the picture check, the right-place rule and the 30-day no-repeat.
- A person's photo is only the main photo of their own Wikipedia article, with a free licence. In a Nepal story that article must
  speak of Nepal. Not sure = no photo, the clip goes on.
- Your own pictures, real news photos and a named real place keep their own picture on their line.
- Full videos, news, videos about one person and comparisons do not use it.
- The check of the finished video still looks for wrong pictures. It knows what each cut-in has to show, and that the subject's own
  clip runs on under other lines on purpose (without this it held a good video back in our test).
- A line without a fitting clip gets its picture the way from before. After three searches without a clip the whole short does.

## Changed after the sample of 28 Dec

- A line that starts in the first 8 seconds never keeps the clip of the line before, when another one fits.
- A small subject gets a much closer second view (1.5 instead of 1.28), and a clip that comes back begins with its other view.
- A cut-in photo stays at most 2.8 s, then the clip is back. A cut-in clip still stays until its line ends.
- A cut-in has to show what the line says: no parade for soldiers on patrol. No fitting picture = the clip goes on.

## The last question: two sides on one screen

When the last line lets the viewer choose between two things a camera can film ("बाघ कि चित्तल?"), the screen splits down the middle.
Each side comes in as the voice says its name, then "VS" lands between them, and both stay to the end.

- The script AI writes the two in `choices`; `trueChoices` keeps them only when the last line is a question that says both.
- Each photo must pass the picture check. Animals and people: the light model finds the head, and both photos are cut so that both heads
  have the same size and height (`heads.ts`). A head that is cut off, or too big or too small in its photo = the next photo. Lakes and
  other things: the best tall cut.
- Both sides or none. A yes/no question, a number, or one side without a sure photo = the ending from before.
- The check of the finished video looks at it too. A fault there takes only the split screen out.
- Log: `[versus] ne: Bengal tiger or Spotted deer side by side from 21.4 s`, or the reason why there is none.

## Switch (GitHub repository variable)

`CLIP_FLOW=off` = every shot has its own picture and no split screen at the end, as before.

## What to look for in the night log

- `[flow] ne: 3 clip(s) carry 6 of 7 lines, 2 other picture(s) cut in`
- `[flow] en: no moving clip of the subject, pictures as before` (Everest, Lumbini, Chitwan and the one-horned rhino have no free clip in our list)
- `[flow] no sure picture of "...": the clip goes on.`

## Where the rules come from

Eight free documentary clips of Terra X (ZDF, on Wikimedia Commons) were measured on 28 Dec 2026. Real animal shots stayed 3 to 13
seconds, always on the animal the voice talks about; hard cuts; a map only when the voice speaks of a place; a lion clip came back after
a cutaway. Shorts need faster views than television, so ours are 1.9 to 4.5 seconds. YouTube Shorts themselves could not be played from
the cloud machine, so their cutting was not measured.
