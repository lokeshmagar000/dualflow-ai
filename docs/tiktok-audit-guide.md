# TikTok मा API बाट Public पोस्ट: App Review र Audit (नेपालीमा गाइड)

> छोटकरीमा: TikTok ले Audit नभएको एपबाट पोस्ट गर्दा **"Only me" (SELF_ONLY)** मात्र दिन्छ, र अकाउन्ट नै
> **Private** हुनुपर्छ। हाम्रो Nepali अकाउन्ट Public भएकाले TikTok ले पोस्ट रोक्यो
> (`unaudited_client_can_only_post_to_private_accounts`)। English को login (refresh token) पुरानो भएर बिग्रिएको छ।
> Audit निःशुल्क छ, तर समय तोकिएको छैन, र TikTok ले "आफ्नै प्रयोगको टुल" लाई अस्वीकार पनि गर्न सक्छ।
> पर्खिने बेलामा: TikTok मा **हातले** पोस्ट गर्ने (अहिले जस्तै)।

---

## १. अहिले तुरुन्तै गर्ने (५ मिनेट)

1. ड्यासबोर्ड → **Channels** → TikTok बक्स → **English** को **Reconnect** थिच्नुहोस्।
   पहिले **tiktok.com** मा English अकाउन्ट (`@namaste.facts`) मा switch गर्नुहोस्, नत्र गलत अकाउन्ट जोडिन्छ।
2. ड्यासबोर्डको TikTok **Upload** बटन अहिले **नथिच्नुहोस्**। अकाउन्ट Public भएसम्म यो सधैँ fail हुन्छ।
   (अकाउन्ट Private बनाउँदा फलोअर बढ्न रोकिन्छ, त्यसैले त्यो सल्लाह दिइँदैन।)

---

## २. TikTok मा दुई चरण छन्

| चरण | के हो | पास भएपछि |
|---|---|---|
| **App Review** | एपलाई `video.publish` / `video.upload` अनुमति दिने जाँच | API बाट पोस्ट गर्न मिल्छ, तर "Only me" मात्र |
| **Direct Post Audit** | पोस्ट गर्ने स्क्रिन TikTok का UX नियम मान्छ कि जाँच्ने | Public ("Everyone") पोस्ट गर्न मिल्छ |

हामीसँग TikTok developer मा **दुई एप** छन् (English: "Dualflow", र Nepali को अर्को)। दुवैलाई यही प्रक्रिया चाहिन्छ।
**developers.tiktok.com** → **Manage apps** मा गएर हरेक एपको Status हेर्नुहोस्:
- *Draft / Not submitted* → तल ३ गर्नुहोस्।
- *Approved* (Production) → सिधै ४ मा जानुहोस्।

---

## ३. App Review पठाउने (एउटा एपको लागि करिब ३० मिनेट)

एपको पेजमा यी कुरा भरिएका हुनुपर्छ (पहिले नै धेरैजसो भरिसकिएको छ):
- **App icon** 1024×1024: project files मा `logos/final/tiktok-app-icon/`
- **Terms URL** `https://dualflow-ai.vercel.app/terms`, **Privacy URL** `https://dualflow-ai.vercel.app/privacy`
- **Web URL** `https://dualflow-ai.vercel.app/` (URL properties मा Verified देखिनुपर्छ)
- **Products**: Login Kit, Content Posting API (**Direct Post** On)
- **Scopes**: `user.info.basic`, `video.upload`, `video.publish`
- **Redirect URI**: `https://dualflow-ai.vercel.app/connect/tiktok/callback`

**App description** (१२० अक्षरभित्र):
```
Dualflow uploads our own Namaste Facts short videos, in Nepali and English, to our own TikTok accounts.
```

**"Explain how each product and scope works in your app"** बक्समा:
```
Login Kit + user.info.basic: the channel owner signs in to connect their own TikTok account and
we show the account nickname and avatar on the posting screen.
video.upload + video.publish (Content Posting API, Direct Post): on the "Ready to upload" page the
owner opens a "Post to TikTok" window, sees which account it will post to, picks the privacy level
from the options TikTok returns (no default), sets comments/Duet/Stitch, can disclose branded
content, edits the caption, agrees to the Music Usage Confirmation, and presses Post.
Videos are our own educational fact videos. No other users' content is accessed.
```

**डेमो भिडियो** (Sandbox मा रेकर्ड गर्नुहोस्, ५० MB भन्दा सानो): पुरानो भिडियो project files को
`tiktok-demo/tiktok-demo-under-50mb.mp4` मा छ। तर त्यसमा English slot मा Nepali अकाउन्ट देखिएको थियो।
**नयाँ बनाउनुहोस्**, र यो क्रम देखाउनुहोस्:
1. login → Channels → TikTok **Connect** → TikTok को Authorize पेज।
2. **Ready to upload** → TikTok **Upload** → खुलेको window मा:
   अकाउन्टको नाम, Privacy छान्ने (पहिले खाली हुन्छ), Comments/Duet/Stitch switch,
   "Disclose video content", caption edit, Music Usage Confirmation वाक्य।
3. **Post** थिच्ने → TikTok app मा पोस्ट पुगेको देखाउने।

---

## ४. Direct Post Audit माग्ने

App Approved भएपछि एपको पेजमा **Content Posting API** भाग खोल्नुहोस्। त्यहाँ Audit माग्ने बटन/फारम हुन्छ
(नाम फरक हुन सक्छ, जस्तै *Apply for audit* वा *Request Direct Post audit*)। नभेटिए screenshot Claude लाई पठाउनुहोस्।

फारमले प्रायः यी सोध्छ:

| सोध्छ | के लेख्ने |
|---|---|
| Expected users | `1 creator (the owner), 2 TikTok accounts` |
| Posts per day | `About 2-4 videos per day across both accounts` |
| Use case | माथिको "Explain how each product..." को पाठ नै |
| Demo video | ३ को नयाँ डेमो भिडियो |

हाम्रो TikTok Upload window (ड्यासबोर्डमा) TikTok का UX नियम मान्ने गरी पहिले नै बनाइएको छ:
अकाउन्टको नाम देखाउँछ, Privacy को default हुँदैन, Comments/Duet/Stitch आफैँ छान्नुपर्छ,
Branded content disclosure, Music Usage Confirmation। तर TikTok ले यसलाई अहिलेसम्म जाँचेको छैन।

⚠️ **इमानदार कुरा:** TikTok ले Audit को समय तोक्दैन। "एक जनाको आफ्नै प्रयोगको टुल" भनेर अस्वीकार पनि हुन सक्छ।
अस्वीकार भए पनि **हातले पोस्ट गर्ने** बाटो सधैँ खुला छ। अर्को निःशुल्क विकल्प पनि छ: TikTok को
**Upload (inbox/draft)** तरिका। यसमा भिडियो TikTok app को inbox मा draft बनेर जान्छ, र तपाईं app मै **Post** थिच्नुहुन्छ।
त्यसलाई Direct Post Audit चाहिँदैन जस्तो देखिन्छ, तर हामीले जाँचेका छैनौँ, र कोड पनि अलिकति फेर्नुपर्छ। चाहे भने Claude लाई भन्नुहोस्।

---

## ५. Audit पास भएपछि

1. TikTok को approval इमेल Claude लाई देखाउनुहोस्।
2. ड्यासबोर्ड → Channels → TikTok **Test now**: "Allowed privacy" मा `PUBLIC_TO_EVERYONE` देखिनुपर्छ।
3. Upload window मा **Everyone** छानेर एउटा भिडियो पोस्ट गर्नुहोस्।
4. (Auto upload चाहिँदा मात्र) GitHub Variable `TIKTOK_PRIVACY` = `PUBLIC_TO_EVERYONE`।

---

## 📚 नयाँ शब्दहरू
- **Scope** = एपलाई दिइने एउटा अनुमति। *video.publish is the scope for posting.*
- **Sandbox** = अभ्यास गर्ने ठाउँ, जहाँ असली जनताले देख्दैनन्। *Record the demo in Sandbox.*
- **Draft** = पूरा नभएको, पोस्ट गर्न बाँकी कुरा। *The video waits as a draft in your inbox.*
- **Disclosure** = कुनै कुरा खुलाएर बताउनु। *Branded content needs a disclosure.*
- **Rejected** = अस्वीकार गरिएको। *If the audit is rejected, we keep posting by hand.*
