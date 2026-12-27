# 5 hashtags and our own handles (2026-12-23)

Owner's ask: more hashtags, and our social handles too, not only the subject.

- **5 hashtags** on every video (shorts had 3): subject, Nepal, `#NamasteFacts`, the channel's own handle
  (`#NamasteFactsNepali` / `#NamasteFactsOfficial`), a second subject tag.
- **One handle line** before the hashtags: `📲 Follow us: YouTube @... · TikTok @... · Facebook @...`.
  Instagram is left out since 2026-12-27: the English account was disabled and the Nepali one could not be opened.
  To put it back, add its line in `CHANNELS` (the lines are in the comment there).
  Nepali videos name only the Nepali accounts, English videos only the English ones. No URLs.
- Old videos on the Ready page get both too, when you copy or download their text.

## Why 5 and not more

The same text is pasted on every platform, so the smallest limit decides. Instagram allows 5 hashtags per post
(press reports of its announcement, December 2025). TikTok is reported to allow 5 as well (no official page found).

## Where in the code

`CHANNELS`, `followLine`, `channelHashtags` (packages/shared/src/brand.ts: change a handle here);
`postHashtags`, `socialTagsOn` (packages/shared/src/content-rules.ts).

## Off switch

`SOCIAL_TAGS=off` on the GitHub Actions worker **and** on the dashboard server: 3 hashtags on a short, no handle line.
