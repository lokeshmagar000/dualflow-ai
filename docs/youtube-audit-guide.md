# YouTube भिडियो Public बनाउने: Google को निःशुल्क Audit (नेपालीमा गाइड)

> छोटकरीमा: अहिले ड्यासबोर्डको **Upload** बाट YouTube मा गएका भिडियो **Private मा लक** हुन्छन्।
> कारण: हाम्रो Google Cloud प्रोजेक्ट `DualFlow` ले YouTube को **API Audit** पास गरेको छैन।
> Audit पास भएपछि मात्र भिडियो Public जान सक्छन्। यो निःशुल्क छ, तर हप्तौँ लाग्न सक्छ।
> पर्खिने बेलामा: भिडियो **आफैँ हातले** YouTube Studio बाट अपलोड गर्ने (अहिले जस्तै)।

---

## १. पहिले बुझौँ: किन Private?

| कारण | के हो | समाधान |
|---|---|---|
| Google को नियम | २८ जुलाई २०२० पछि बनेका, Audit नभएका प्रोजेक्टबाट `videos.insert` (API अपलोड) गरिएका सबै भिडियो **Private मा लक** हुन्छन्। | Audit पास गर्ने (यो गाइड) |
| हाम्रो सेटिङ | GitHub Variable `YOUTUBE_PRIVACY` राखिएको छैन, त्यसैले सुरक्षित default `private` चल्छ। | Audit पास भएपछि मात्र `public` राख्ने |

⚠️ **लक भएका भिडियो Public बनाउन मिल्दैन** (Google ले appeal पनि मान्दैन)। १३ डिसेम्बरमा गएका ६ वटा
Private भिडियो YouTube Studio बाट **Delete** गर्नुहोस्, अनि ती कथा चाहिँ हातले फेरि अपलोड गर्नुहोस्।

---

## २. Audit भन्दा पहिले तयारी (करिब ३० मिनेट)

### २क. Google Cloud प्रोजेक्ट जाँच्ने
1. **console.cloud.google.com** मा जानुहोस्, माथि प्रोजेक्ट `DualFlow` छानिएको छ कि हेर्नुहोस्।
2. ☰ → **Google Auth Platform** → **Audience**: **In production** लेखिएको हुनुपर्छ (Testing होइन)।
3. ☰ → **IAM & Admin** → **Settings**: **Project number** (अंक मात्र) कपी गरेर राख्नुहोस्। फारममा चाहिन्छ।

### २ख. Privacy Policy र Terms पेज
Google ले `https://dualflow-ai.vercel.app/privacy` र `/terms` हेर्छ। YouTube Audit मा प्रायः यी कुरा माग्छन्:
- Privacy पेजमा: "यो एपले **YouTube API Services** प्रयोग गर्छ" भन्ने वाक्य, **Google Privacy Policy** को लिङ्क
  (`https://policies.google.com/privacy`), र अनुमति हटाउने तरिका
  (`https://security.google.com/settings/security/permissions`)।
- Terms पेजमा: **YouTube Terms of Service** को लिङ्क (`https://www.youtube.com/t/terms`)।

👉 अहिलेका हाम्रा पेजमा यी लिङ्क **छैनन्**। फारम पठाउनुअघि Claude लाई भन्नुहोस्:
"privacy र terms पेजमा YouTube लिङ्कहरू थप्नुहोस्"। यो सानो काम हो।

### २ग. डेमो भिडियो (स्क्रिन रेकर्डिङ, २-३ मिनेट, आवाज नभए पनि हुन्छ)
Mac मा **Cmd + Shift + 5** थिचेर स्क्रिन रेकर्ड गर्नुहोस्। क्रम यस्तो राख्नुहोस्:
1. ड्यासबोर्डमा login गर्ने → **Channels** पेज → YouTube बक्स देखाउने।
2. **Connect** थिच्ने → Google को अनुमति माग्ने पेज (कुन channel छान्ने) देखाउने।
3. **Ready to upload** पेज → एउटा भिडियोको **Upload** थिच्ने।
4. YouTube Studio खोलेर त्यो भिडियो पुगेको देखाउने।
5. अन्त्यमा `/privacy` र `/terms` पेज देखाउने।

भिडियो YouTube मा **Unlisted** गरेर राख्नुहोस्, फारममा त्यसको लिङ्क दिनुहोस्।

---

## ३. फारम भर्ने (करिब २० मिनेट)

फारम: **YouTube API Services - Audit and Quota Extension Form**
लिङ्क: <https://support.google.com/youtube/contact/yt_api_form>
(YouTube च्यानल भएको आफ्नै Gmail बाट खोल्नुहोस्।)

फारम अङ्ग्रेजीमा छ। तल **बायाँ** = फारमले के सोध्छ, **दायाँ** = के लेख्ने (कपी गर्नुहोस्)।
`< >` भित्रको भाग आफ्नै जानकारीले बदल्नुहोस्।

| फारमले सोध्छ | के लेख्ने |
|---|---|
| Name / Email | तपाईंको नाम र YouTube च्यानल भएको Gmail |
| Organization name | `Namaste Facts` |
| Organization website | `https://lokmagar.com.np` |
| Organization address | तपाईंको ठेगाना |
| Google Cloud project number | २क मा कपी गरेको अंक |
| API client name | `DualFlow` |
| Is this for internal use only? | **Yes** (आफ्नै च्यानलका लागि मात्र) |
| Link to the API client | `https://dualflow-ai.vercel.app` (login चाहिन्छ भनेर लेख्नुहोस्) |
| Which YouTube API Services? | `YouTube Data API v3` |
| Quota needed | `Default quota (10,000 units/day) is enough. We request the audit only so uploads are not locked as private.` |
| Privacy policy URL | `https://dualflow-ai.vercel.app/privacy` |
| Terms of service URL | `https://dualflow-ai.vercel.app/terms` |
| Demo / screencast | २ग को Unlisted भिडियोको लिङ्क |

**"Describe your API client / use case"** वाला ठूलो बक्समा यो कपी गर्नुहोस्:

```
DualFlow is a private, internal tool used only by me, the owner of two YouTube channels:
"Namaste Facts" (English) and "Namaste Facts Nepali" (Nepali). It makes short educational
fact videos about Nepal and the world, and uploads them to these two channels only.

How it uses the YouTube Data API v3:
- OAuth 2.0 with scopes youtube.upload and youtube.readonly, authorized by me for my own channels.
- videos.insert to upload my own videos (about 2-4 Shorts per day and 1 long video per week).
- thumbnails.set for long videos, and channels.list (mine=true) to show the connected channel name.

It has no other users, does not access anyone else's data, and does not download, display or
store YouTube content from other channels. Tokens are stored encrypted and can be revoked at any
time from Google account permissions. Uploads currently get locked as private because the
project is not yet audited, so we request an audit to allow public uploads of our own content.
```

पठाएपछि YouTube API टोलीले इमेलमा प्रश्न सोध्न सक्छ। **इमेल नियमित हेर्नुहोस्** र जवाफ Claude सँग मिलेर लेख्नुहोस्।

---

## ४. पर्खिने बेलामा के गर्ने

- ड्यासबोर्डको **Upload** बटन **नथिच्नुहोस्**। यसले त्यो भाषाका सबै जोडिएका च्यानलमा पठाउँछ, र YouTube मा Private मा लक हुन्छ।
- **Ready to upload** बाट भिडियो डाउनलोड गरेर YouTube Studio मा हातले अपलोड गर्नुहोस्। यो Public जान्छ।
- Auto upload **Off** नै राख्नुहोस्।

## ५. Audit पास भएपछि

1. Google को "approved/compliant" इमेल Claude लाई देखाउनुहोस्।
2. GitHub → repo → **Settings → Secrets and variables → Actions → Variables** → **New variable**:
   नाम `YOUTUBE_PRIVACY`, मान `public`।
3. एउटा भिडियोमा **Upload** थिचेर Public गयो कि हेर्नुहोस्।

---

## 📚 नयाँ शब्दहरू
- **Audit** = आधिकारिक जाँच। *Google audits the app before uploads can be public.*
- **Quota** = दिनमा प्रयोग गर्न पाइने सीमा। *The default quota is 10,000 units per day.*
- **Screencast** = स्क्रिन रेकर्डिङ भिडियो। *Record a screencast of the upload.*
- **Internal use** = आफ्नो लागि मात्र, अरूको लागि होइन। *DualFlow is for internal use only.*
- **Revoke** = दिएको अनुमति फिर्ता लिनु। *You can revoke access at any time.*
