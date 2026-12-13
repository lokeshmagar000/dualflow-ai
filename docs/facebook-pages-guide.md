# Facebook Pages (र Instagram) लाई DualFlow सँग जोड्ने (नेपालीमा गाइड)

> छोटकरीमा: Facebook ले API बाट **Page** मा मात्र पोस्ट गर्न दिन्छ, व्यक्तिगत प्रोफाइलमा दिँदैन।
> अब तपाईंको व्यक्तिगत प्रोफाइलमा **दुई Page** (Namaste Facts नेपाली + Namaste Facts English) छन्, त्यसैले यो बाटो फेरि खुल्यो।
> सबैभन्दा सजिलो तरिका: ड्यासबोर्डको **Connect** बटन (भाग ३)। यसले Page ID र Page token आफैँ लिन्छ र सुरक्षित राख्छ।
> GitHub Secrets मा हातले token राख्ने तरिका (भाग ५) Connect नचलेमा मात्र प्रयोग गर्नुहोस्।

---

## १. सुरु गर्नुअघि जाँच (५ मिनेट)

1. **facebook.com** मा आफ्नो **व्यक्तिगत प्रोफाइल** बाट login गर्नुहोस् (Page को रूपमा होइन)।
   माथि दायाँ आफ्नो फोटो थिच्दा आफ्नै नाम देखिनुपर्छ।
2. हरेक Page मा तपाईंलाई **पूरा अधिकार** छ कि हेर्नुहोस्:
   Page मा switch → **Settings → Page setup → Page access** → तपाईंको नामको अगाडि
   **"Facebook access" + "Full control"** हुनुपर्छ।
3. Page को नाममा भाषा छुट्याउने शब्द राख्नुहोस्: Nepali Page को नाममा **नेपाली** वा **Nepali** हुनुपर्छ।
   DualFlow ले नामबाटै कुन Page कुन भाषाको हो भनेर चिन्छ।
4. **Instagram पनि चाहिए:** दुवै Instagram अकाउन्ट **Professional** (Creator वा Business) हुनुपर्छ, र हरेक
   आफ्नै Page सँग **link** हुनुपर्छ: Page → **Settings → Linked accounts → Instagram → Connect**।
   (Nepali IG → Nepali Page, English IG → English Page।)

---

## २. Meta App तयार पार्ने (करिब २० मिनेट)

तपाईंसँग पहिले नै **"Dualflow en"** नामको Meta app छ। त्यही प्रयोग गर्न सकिन्छ।

1. **developers.facebook.com** → **My Apps** → **Dualflow en**।
2. बायाँ **Use cases** मा **"Manage everything on your Page"** छ कि हेर्नुहोस्। छैन भने **Add use case** बाट थप्नुहोस्।
   Instagram पनि चाहिए **"Manage messaging & content on Instagram"** (API setup **with Facebook login**) पनि थप्नुहोस्।
3. ती use case भित्र **Permissions** मा यी ६ वटा **Add/Ready** हुनुपर्छ:
   `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `business_management`,
   `instagram_basic`, `instagram_content_publish`
4. **App settings → Basic**: Privacy URL `https://dualflow-ai.vercel.app/privacy`, Terms URL
   `https://dualflow-ai.vercel.app/terms`, Data deletion URL `https://dualflow-ai.vercel.app/privacy`, icon, category
   **Education** → **Save changes**।
5. **Facebook Login (for Business) → Settings → Valid OAuth Redirect URIs**:
   `https://dualflow-ai.vercel.app/connect/meta/callback` → **Save**।
6. **Facebook Login for Business** छ भने मात्र: **Configurations → Create configuration** →
   Access token = **User access token** (System-user होइन) → माथिका ६ वटै अनुमति टिक → **Create** →
   **Configuration ID** कपी गर्नुहोस्। (पुरानो configuration मा कम अनुमति थियो, त्यसैले नयाँ बनाउनु राम्रो।)

---

## ३. ड्यासबोर्डबाट Connect (सबैभन्दा सजिलो, ५ मिनेट)

1. ड्यासबोर्ड → **Channels** → **Facebook Pages** बक्स → **Step A**:
   **App ID**, **App secret** (App settings → Basic मा *Show*), र Configuration ID (बनाएको भए) → **Save keys**।
2. **Connect Facebook + Instagram** थिच्नुहोस्। Facebook को window मा:
   - **Opt in to all current and future Pages** छान्नुहोस् (वा दुवै Page र दुवै Instagram टिक गर्नुहोस्)।
   - Facebook ले **६ वटा** अनुमति देखाउनुपर्छ। "Manage your business" र "Show a list of Pages" मात्र देखियो भने
     configuration गलत छ: भाग २ को चरण ६ फेरि गर्नुहोस्।
   - **Continue / Save** थिच्दै ड्यासबोर्डमा फर्कनुहोस्।
3. जाँच्नुहोस्: **नेपाली** मा *Namaste Facts नेपाली* र **English** मा *Namaste Facts* देखिनुपर्छ।
   उल्टो भए **Wrong language? Swap** थिच्नुहोस्।
4. **Test now** थिच्नुहोस्। "Connected to Page ..." देखिनुपर्छ।

यसरी बनेका Page token **expire हुँदैनन्** (Facebook password फेरे वा app हटाए मात्र बिग्रन्छन्)।
ड्यासबोर्डमा राखेका token ले GitHub Secrets लाई जित्छन्, त्यसैले GitHub मा केही राख्नु पर्दैन।

---

## ४. "Development mode" भनेको के हो? (महत्त्वपूर्ण)

- Meta app **Development** मा हुँदा, API बाट गरिएको पोस्ट **app मा role भएका मान्छेले मात्र** (तपाईं, admin/tester)
  देख्छन्। अरू जनताले देख्दैनन्। त्यसैले "पोस्ट त गयो तर कसैले हेरेन" जस्तो हुन्छ।
- **Live** मा लगेपछि सबैले देख्छन्। App पेजको माथि **App mode: Development → Live** switch छ।
- Live मा लैजान Privacy URL, Terms URL, Data deletion URL, icon, category भरिएको हुनुपर्छ (भाग २, चरण ४)।
- आफ्नै Page मा, admin को रूपमा, धेरैजसो App Review बिना काम गर्छ। तर Meta ले `pages_manage_posts` आदिको लागि
  **App Review** माग्यो भने स्क्रिन रेकर्डिङ चाहिन्छ। त्यस्तो भए Claude लाई भन्नुहोस्, हामी तयार गर्छौँ।
- केही नयाँ "Business" प्रकारका app मा Development/Live switch नै हुँदैन, *access level* मात्र हुन्छ।
  त्यस्तोमा पनि admin ले आफ्नै Page मा पोस्ट गर्न पाउँछ।
- **पक्का गर्ने तरिका:** पहिलो पोस्टपछि Facebook बाट **logout** गरेर (वा अर्को फोनबाट) Page हेर्नुहोस्। पोस्ट देखियो भने Public हो।

---

## ५. हातले token लिने र GitHub Secrets मा राख्ने (Connect नचलेमा मात्र)

1. developers.facebook.com → **Tools → Graph API Explorer**।
2. दायाँ **Meta App** = Dualflow en, **User or Page** = *Get User Access Token*।
   **Permissions** मा भाग २ का ६ वटा थप्नुहोस् → **Generate Access Token** → दुवै Page/IG अनुमति दिनुहोस्।
3. **Tools → Access Token Debugger** → token paste → **Debug** → तल **Extend Access Token** → नयाँ (६० दिने) token कपी।
4. Graph API Explorer मा फर्केर त्यो लामो token राख्नुहोस्, अनि यो चलाउनुहोस्:
   ```
   me/accounts?fields=name,id,access_token,instagram_business_account
   ```
   हरेक Page को लागि:
   - `id` = **Page ID**
   - `access_token` = **Page token** (लामो token बाट बनेकाले expire हुँदैन)
   - `instagram_business_account.id` = **Instagram ID** (link गरेको भए)
5. पक्का गर्न: Page token लाई Access Token Debugger मा राख्दा **Expires: Never** देखिनुपर्छ।
6. GitHub → repo → **Settings → Secrets and variables → Actions → New repository secret**:

   | Secret को नाम | मान |
   |---|---|
   | `FACEBOOK_PAGE_ID_NE` | Nepali Page को `id` |
   | `FACEBOOK_PAGE_TOKEN_NE` | Nepali Page को `access_token` |
   | `INSTAGRAM_USER_ID_NE` | Nepali IG को id (भए) |
   | `FACEBOOK_PAGE_ID_EN` | English Page को `id` |
   | `FACEBOOK_PAGE_TOKEN_EN` | English Page को `access_token` |
   | `INSTAGRAM_USER_ID_EN` | English IG को id (भए) |

⚠️ token **कसैलाई नदेखाउनुहोस्**, च्याटमा पनि paste नगर्नुहोस्। सिधै GitHub Secrets मा मात्र राख्नुहोस्।

---

## ६. पहिलो परीक्षण

1. Auto upload **Off** नै राख्नुहोस्।
2. **Ready to upload** मा एउटा भिडियोको **Upload** थिच्नुहोस्।
   ⚠️ अहिले **Upload** बटनले त्यो भाषाका **सबै जोडिएका च्यानल** मा पठाउँछ। त्यसैले Facebook सँगै
   YouTube मा पनि जान्छ (Audit नभएसम्म Private मा लक हुन्छ, पछि Studio बाट Delete गर्नुहोस्), र TikTok fail हुन्छ।
   "Facebook मात्र" छान्ने सुविधा चाहिए Claude लाई भन्नुहोस् (सानो कोड परिवर्तन)।
3. Facebook Page मा Reel पुग्यो कि हेर्नुहोस्, अनि logout गरेर पनि देखिन्छ कि जाँच्नुहोस् (भाग ४)।
4. Error आयो भने Channels पेजको रातो लेखको screenshot Claude लाई पठाउनुहोस्।

---

## 📚 नयाँ शब्दहरू
- **Page token** = Page को नाममा पोस्ट गर्ने गोप्य चाबी। *Keep the Page token secret.*
- **Long-lived** = धेरै समय चल्ने। *Extend the token to a long-lived one.*
- **Role** = app मा तपाईंको पद (admin, tester)। *Only people with a role can see test posts.*
- **Linked** = जोडिएको। *Each Instagram account is linked to its own Page.*
- **Expire** = म्याद सकिनु। *This Page token does not expire.*
