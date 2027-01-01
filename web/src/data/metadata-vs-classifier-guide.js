// Copy for the "metadata evidence vs classifier score" comparison.
// AICheck365 behavior follows src/web.rs, src/scripts/detect.js and
// public/scripts/state.js. Sample results were produced with the shipped wasm on
// 2027-01-01; some sample certificates expire during 2027 and will then move to
// state D. Hive facts come from its API docs and web tool page, SynthID facts
// from Google's pages (see SynthIDDetectorArticle.astro), Gemini facts from its
// help page (SOURCES.geminiVerify, read 2027-01-01). Do not add vendors
// here without a source.
export const SLUG = 'metadata-vs-ai-classifier-detection';
export const PUBLISHED_AT = '2027-01-01';
export const UPDATED_AT = '2027-01-01';

export const SOURCES = {
  hiveDocs: 'https://docs.thehive.ai/docs/ai-image-and-video-detection',
  hiveWeb: 'https://hivemoderation.com/ai-generated-content-detection',
  synthid: 'https://synthid.com/',
  synthidLaunch:
    'https://blog.google/innovation-and-ai/models-and-research/google-deepmind/synth-id-ai-content/',
  geminiVerify: 'https://support.google.com/gemini/answer/16722517?hl=en',
  c2pa: 'https://spec.c2pa.org/specifications/specifications/2.2/index.html',
  iptc: 'https://cv.iptc.org/newscodes/digitalsourcetype/',
};

export const GUIDE = {
  en: {
    title: 'Metadata vs AI Classifier Detectors: C2PA, SynthID & Hive | AICheck365',
    description:
      'Why one AI detector shows a signed field and another says “87% AI”. How metadata checks, classifiers such as Hive and SynthID differ, and when to use each.',
    home: 'Home',
    blog: 'Blog',
    crumb: 'Metadata vs AI classifiers',
    h1: 'Metadata evidence vs AI classifier scores: C2PA, SynthID and Hive compared',
    meta: 'Published 2027-01-01 · About 6 minutes · Samples tested 2027-01-01',
    lead: 'Upload one picture to two AI detectors and you may get “87% AI” from the first and “no signal found” from the second. Neither has to be broken. They answer different questions, and mixing up the two is how real photos get called fake and fake ones get a pass.',
    directHeading: 'Short answer',
    direct:
      'A metadata check asks whether the file still carries a record of how it was made, and shows you that record. A classifier asks whether the pixels look like the AI images it was trained on, and returns a probability. A watermark check asks whether one particular invisible mark is present. Start with the record, because it can be verified. Use a watermark check when the record is gone, and treat a classifier score as a hint.',
    compareHeading: 'Three approaches side by side',
    compareColumns: [
      '',
      'Metadata evidence (AICheck365)',
      'AI classifier (for example Hive)',
      'Watermark check (SynthID Detector)',
    ],
    compareRows: [
      [
        'What it reads',
        'C2PA, EXIF/XMP, PNG text, MP4 fields and SEI markers, ID3 and WAV tags',
        'Patterns in the content that a trained model has learned',
        'An invisible mark that the generator wove into the image, video or audio',
      ],
      [
        'What you get',
        'The field, its value and how strong that kind of evidence is',
        'Hive’s docs describe scores from 0 to 1 for AI-generated or not, plus a likely generator. For images, C2PA data is returned too when present',
        'Detected or not detected, with the segments for video and audio',
      ],
      [
        'Where the file goes',
        'It stays in your browser',
        'To the provider. Hive’s web tool takes an upload or a media URL',
        'To Google, after you sign in. Google says files are deleted once the result is returned',
      ],
      [
        'After a screenshot or repost',
        'Usually finds nothing, because the record is gone',
        'Can still return a score, though compression may change it',
        'Designed to survive filters and lossy compression',
      ],
      [
        'Blind spot',
        'Any copy that lost its metadata, and tools that never write any',
        'Can be wrong in both directions, and the score does not explain itself',
        'Tools that do not use SynthID. Google’s announcement names its own tools and those of OpenAI, NVIDIA, Kakao and Apple',
      ],
    ],
    scoreHeading: 'Why “87% AI” is not evidence by itself',
    score: [
      'A probability describes the model’s confidence, not a fact stored in the file. Two classifiers can disagree about the same picture, and a new generator or a heavy edit can move the score. You also cannot check the reasoning: there is no field to open.',
      'That does not make classifiers useless. They are the only one of the three that has something to say about a stripped image from a tool that never labels its output. Hive’s own documentation recommends looking at the entire response and not a single value. The trouble starts when a score is quoted as proof.',
    ],
    printsHeading: 'What AICheck365 shows on screen',
    printsIntro:
      'There is no percentage. Every result lands in one of four states, with the matching fields listed below it. You can load these samples yourself on the homepage.',
    printsColumns: ['Result', 'Sample file', 'What it found'],
    prints: [
      [
        'Verifiable origin credentials found',
        'Adobe Firefly JPEG and Google Veo MP4',
        'A valid C2PA signature and digitalSourceType: trainedAlgorithmicMedia. The Veo file also carries the MP4 field ©too: Google',
      ],
      [
        'AI-related metadata found',
        'ComfyUI PNG',
        'prompt and workflow text chunks. Useful, but unsigned, so anyone could edit them',
      ],
      [
        'No identifiable origin signals found',
        'Plain photo, screenshot',
        'Nothing. This is not a claim that a person made it',
      ],
      [
        'Origin claim could not be verified',
        'Tampered JPEG',
        'A C2PA manifest whose content hash no longer matches the file',
      ],
    ],
    limitsHeading: 'What AICheck365 cannot do',
    limits: [
      'It checks that a C2PA signature is valid and matches the file. It has no built-in list of trusted signers, so it says “valid” and never “trusted”.',
      'It cannot read SynthID. It can only show a C2PA manifest that says SynthID was applied.',
      'It has two weak statistical checks: when the first check of a video finds no signal at all, up to three frames (typically at 25%, 50% and 75%) are tested for one open-source watermark type, DWT-DCT; and uncompressed 16-bit PCM WAV files with enough audio samples get a simple spectrum test. Both are labelled as heuristics.',
      'It does not judge faces, hands, lighting or motion.',
    ],
    googleHeading: 'Gemini or SynthID Detector: what each Google check covers',
    google: [
      [
        'Gemini',
        'Upload one image, video or audio file and ask whether it was made with Google AI. Google’s help page says Gemini can currently only recognize SynthID in content from Google’s own AI tools, so a file from a partner can come back empty. You need to be signed in, and the limits are 100 MB per file and less than 90 seconds per video.',
      ],
      [
        'Content Credentials in Gemini',
        'Gemini can also read C2PA Content Credentials, on gemini.google.com and in the Android app; Google says the iOS app will follow. It supports version 2.2 and later from products on the C2PA conforming list, so older or other credentials may not be accepted. Google notes that credentials show origin and history, and do not tell you whether a file is definitely AI-generated.',
      ],
      [
        'SynthID Detector',
        'The separate site at synthid.com looks for the SynthID watermark in files from Google and its partners. Google’s announcement does not mention Content Credentials there, so use Gemini or a C2PA validator for those.',
      ],
      [
        'No watermark found',
        'In both tools this only means that no supported SynthID mark was found in this copy. Another AI system could still have made the file.',
      ],
    ],
    workflowHeading: 'Which check to run first',
    workflow: [
      [
        'Read the file locally',
        'It takes seconds and nothing is uploaded. A valid signed record that declares AI generation settles most cases.',
      ],
      [
        'Check for SynthID if the record is gone',
        'Worth doing when the media may come from Google or one of its SynthID partners. Use SynthID Detector for partner tools; Gemini is enough for Google’s own. Either way the file is uploaded to Google.',
      ],
      [
        'Find the first publication',
        'A reverse image search or the original post often answers the question faster than another detector.',
      ],
      [
        'Use a classifier score last',
        'Try two, note the date and the exact copy you tested, and do not accuse anyone on the score alone.',
      ],
    ],
    ctaLead: 'Have the file? See which record it still carries. It stays in your browser.',
    ctas: [
      ['/en/', 'Check an image, video or audio file'],
      ['/en/ai-video-detector/', 'Free AI video detector online'],
    ],
    faqHeading: 'FAQ',
    faq: [
      [
        'Which method is more accurate?',
        'There is no fair single number, because they fail on different files. A valid signature that declares AI generation is far stronger than any score. On a stripped copy the metadata check has nothing to read, and a classifier may still give a useful hint.',
      ],
      [
        'A classifier says 90% AI but AICheck365 finds nothing. Who is right?',
        'Possibly both. The copy may have lost its metadata, or the classifier may be wrong. Ask for the original file, or check for SynthID, before you decide.',
      ],
      [
        'Can metadata be faked?',
        'Unsigned metadata can: EXIF, XMP and PNG text are easy to edit. A C2PA signature cannot be altered without breaking validation, but the whole manifest can be removed.',
      ],
      [
        'Does Hive read metadata as well?',
        'For images, yes. According to its documentation, the API returns an image’s C2PA metadata, if there is any, next to the model’s scores. The documentation says nothing similar about video. It also warns that metadata can be stripped or falsified.',
      ],
      [
        'Does AICheck365 use an AI model?',
        'No. It parses fields, verifies C2PA signatures and applies fixed rules, all in your browser.',
      ],
    ],
    relatedHeading: 'Related guides',
    related: [
      ['/en/blog/synthid-detector/', 'How SynthID Detector works'],
      ['/en/blog/what-is-c2pa/', 'What C2PA is'],
      ['/en/tools/c2pa-validator/', 'C2PA validator'],
      ['/en/methodology/', 'How AICheck365 weighs evidence'],
    ],
    sourcesHeading: 'Sources',
    sourceNotes: {
      hiveDocs: 'Hive API docs: Image and Video Detection (read 2027-01-01)',
      hiveWeb: 'Hive: AI-generated content detection web tool (read 2027-01-01)',
      synthid: 'SynthID Detector',
      synthidLaunch:
        'Google: SynthID Detector public launch and partners (Oct 7, 2026, updated since)',
      geminiVerify:
        'Google: Verify AI-generated images, videos, and audio in Gemini (read 2027-01-01)',
      c2pa: 'C2PA Technical Specification 2.2',
      iptc: 'IPTC Digital Source Type vocabulary',
    },
  },
  'zh-TW': {
    title: 'AI 檢測原理比較：元數據驗證 vs 機率分類器（Hive、SynthID）| AICheck365',
    description:
      '為什麼有的 AI 檢測工具顯示簽章欄位，有的只說「87% AI」？比較 C2PA 元數據驗證、Hive 這類機率分類器與 SynthID 浮水印的原理、盲點與使用順序。',
    home: '首頁',
    blog: '部落格',
    crumb: 'AI 檢測原理比較',
    h1: 'AI 檢測原理比較：元數據證據、機率分類器與 SynthID 浮水印',
    meta: '2027-01-01 發布 · 約 6 分鐘 · 樣本測試日期 2027-01-01',
    lead: '同一張圖丟進兩個 AI 檢測工具，一個說「87% AI」，另一個說「未發現訊號」。兩個工具可能都沒壞，只是回答的問題不一樣。把兩種答案混為一談，真照片會被當成假的，假圖也會被放過。',
    directHeading: '先說結論',
    direct:
      '元數據檢查看的是：這個檔案還留著製作紀錄嗎？有的話直接把紀錄給你看。分類器看的是：畫面像不像它學過的 AI 圖？答案是一個機率。浮水印檢查只找某一種隱形標記。建議先查紀錄，因為紀錄可以驗證；紀錄不見了再查浮水印；分類器分數只當參考線索。',
    compareHeading: '三種做法對照',
    compareColumns: [
      '',
      '元數據證據（AICheck365）',
      'AI 分類器（以 Hive 為例）',
      '浮水印檢查（SynthID Detector）',
    ],
    compareRows: [
      [
        '讀什麼',
        'C2PA、EXIF/XMP、PNG 文字區塊、MP4 欄位與 SEI 標記、ID3 與 WAV 標籤',
        '模型從大量內容學到的特徵',
        '生成工具織進圖片、影片或聲音的隱形標記',
      ],
      [
        '給你什麼',
        '命中的欄位、內容，以及這類證據有多強',
        'Hive 文件說明會回傳 0 到 1 的「AI 生成」分數與可能的生成工具；圖片若有 C2PA 也會一併回傳',
        '有或沒有偵測到；影片與音訊會標出片段',
      ],
      [
        '檔案去哪裡',
        '留在你的瀏覽器',
        '送到服務商。Hive 的網頁工具接受上傳或媒體網址',
        '登入後上傳到 Google。Google 表示回傳結果後即刪除',
      ],
      [
        '截圖或轉傳之後',
        '通常查不到，因為紀錄已經不在',
        '仍會給分數，但壓縮可能影響結果',
        '設計上能撐過濾鏡與有損壓縮',
      ],
      [
        '盲點',
        '紀錄被清掉的副本，以及從不寫紀錄的工具',
        '兩個方向都可能判錯，分數也不說明理由',
        '沒有採用 SynthID 的工具。Google 公告列出的是自家、OpenAI、NVIDIA、Kakao 與 Apple',
      ],
    ],
    scoreHeading: '「87% AI」為什麼不能單獨當證據',
    score: [
      '機率代表模型有多確定，不是檔案裡存著的事實。兩個分類器看同一張圖可能給出相反答案，遇到新的生成工具或大幅修圖，分數也會變動。你也沒辦法查它的理由，因為沒有欄位可以打開。',
      '這不代表分類器沒用。圖片被清掉紀錄、生成工具又從不標示時，三種方法裡只有它還能說點什麼。Hive 自己的文件也建議看完整的回傳內容，不要只看單一數值。問題出在把分數當成鐵證。',
    ],
    printsHeading: 'AICheck365 實際顯示什麼',
    printsIntro:
      '畫面上沒有百分比。每個結果會落在四種狀態之一，下方列出命中的欄位。這些樣本都可以在首頁直接載入。',
    printsColumns: ['結果', '樣本檔案', '查到什麼'],
    prints: [
      [
        '發現可驗證的來源憑證',
        'Adobe Firefly JPEG、Google Veo MP4',
        'C2PA 簽章有效，且 digitalSourceType 為 trainedAlgorithmicMedia。Veo 影片另有 MP4 欄位 ©too: Google',
      ],
      [
        '發現 AI 相關元數據',
        'ComfyUI PNG',
        'prompt 與 workflow 文字區塊。資訊很多，但沒有簽章，任何人都能改',
      ],
      ['未發現可識別的來源訊號', '一般照片、截圖', '什麼都沒有。這不等於「是人做的」'],
      ['來源聲明無法完成驗證', '被竄改的 JPEG', '有 C2PA manifest，但內容雜湊與檔案對不上'],
    ],
    limitsHeading: 'AICheck365 做不到的事',
    limits: [
      '能確認 C2PA 簽章有效且與檔案相符，但沒有內建信任清單，所以只會說「有效」，不會說「受信任」。',
      '讀不到 SynthID。只能顯示 C2PA manifest 裡「已套用 SynthID」的聲明。',
      '有兩項較弱的統計檢查：影片初步檢查完全沒有訊號時，會嘗試抽取最多三個影格（通常在 25%、50%、75% 處），只找一種開源隱形浮水印（DWT-DCT）；未壓縮的 16-bit PCM WAV 若音訊取樣數足夠，會做簡單的頻譜檢查。兩者都標示為推測性線索。',
      '不會判斷臉、手、光線或動作是否自然。',
    ],
    googleHeading: 'Gemini 和 SynthID Detector 查的範圍不一樣',
    google: [
      [
        'Gemini',
        '上傳一個圖片、影片或音訊檔，問它是不是用 Google AI 做的。Google 說明頁指出，Gemini 目前只能辨識 Google 自家 AI 工具內容裡的 SynthID，合作夥伴的檔案可能查不到。需要登入，單檔上限 100 MB，影片要短於 90 秒。',
      ],
      [
        'Gemini 裡的 Content Credentials',
        'Gemini 也能讀 C2PA Content Credentials，目前可在 gemini.google.com 和 Android App 使用，Google 表示 iOS 版稍後推出。它支援 2.2 以上版本，且產品要在 C2PA 符合性清單上，較舊或清單外的憑證可能不被接受。Google 也提醒，憑證提供的是來源與編輯紀錄，不能告訴你檔案是否一定由 AI 生成。',
      ],
      [
        'SynthID Detector',
        'synthid.com 是另一個網站，查的是 Google 與合作夥伴檔案裡的 SynthID 浮水印。Google 的公告沒有提到它支援 Content Credentials，要查憑證請用 Gemini 或 C2PA 驗證工具。',
      ],
      [
        '沒查到浮水印時',
        '兩個工具都只代表這份副本裡沒找到它支援的 SynthID 標記，檔案仍可能出自其他 AI 工具。',
      ],
    ],
    workflowHeading: '建議的檢查順序',
    workflow: [
      ['先在本機讀檔案', '幾秒就好，不用上傳。有效簽章加上 AI 生成聲明，多半就能下結論。'],
      [
        '紀錄不見了，再查 SynthID',
        '內容可能來自 Google 或 SynthID 合作夥伴時值得做。合作夥伴的工具用 SynthID Detector 查；只懷疑 Google 自家工具，用 Gemini 就可以。兩者都會把檔案上傳到 Google。',
      ],
      ['找最早的發布處', '以圖搜圖或找到原始貼文，常常比再換一個檢測工具更快有答案。'],
      ['分類器分數放最後', '至少用兩個，記下日期與測試的是哪一份副本。不要只憑分數指控別人。'],
    ],
    ctaLead: '手上有檔案？先看看它還留著哪些紀錄，檔案不會離開瀏覽器。',
    ctas: [
      ['/zh-TW/', '檢查圖片、影片或音訊'],
      ['/zh-TW/ai-image-checker/', 'AI 圖片辨識網站'],
    ],
    faqHeading: '常見問題',
    faq: [
      [
        '哪一種方法比較準？',
        '沒有一個公平的數字，因為它們在不同的檔案上失手。有效簽章加上 AI 生成聲明，比任何分數都有力；紀錄被清掉的副本，元數據檢查就無從下手，分類器可能還有參考價值。',
      ],
      [
        '分類器說 90% AI，AICheck365 卻查不到，該信誰？',
        '兩邊可能都沒錯：這份副本可能已經失去紀錄，也可能是分類器誤判。先要原始檔，或查一下 SynthID，再下判斷。',
      ],
      [
        '元數據可以造假嗎？',
        '沒有簽章的可以，EXIF、XMP、PNG 文字都很容易改。C2PA 簽章一改就驗證失敗，但整份 manifest 可以被刪掉。',
      ],
      [
        'Hive 也會讀元數據嗎？',
        '圖片會。依其文件，圖片含有 C2PA 時，API 會連同模型分數一起回傳；影片則沒有這樣的說明。文件也提醒元數據可能被移除或偽造。',
      ],
      [
        'AICheck365 有用 AI 模型嗎？',
        '沒有。它解析欄位、驗證 C2PA 簽章並套用固定規則，全部在瀏覽器裡完成。',
      ],
    ],
    relatedHeading: '相關指南',
    related: [
      ['/zh-TW/blog/what-is-c2pa/', 'C2PA 是什麼'],
      ['/zh-TW/blog/how-to-detect-ai-images/', '如何判斷 AI 圖片'],
      ['/zh-TW/tools/c2pa-validator/', 'C2PA 驗證工具'],
      ['/zh-TW/methodology/', '證據分級方法'],
    ],
    sourcesHeading: '參考來源',
    sourceNotes: {
      hiveDocs: 'Hive API 文件：圖片與影片偵測（2027-01-01 查閱）',
      hiveWeb: 'Hive：AI 生成內容偵測網頁工具（2027-01-01 查閱）',
      synthid: 'SynthID Detector',
      synthidLaunch: 'Google：SynthID Detector 全球開放與合作方（2026-10-07 發布，之後有更新）',
      geminiVerify: 'Google：在 Gemini 驗證 AI 生成的圖片、影片和音訊（2027-01-01 查閱）',
      c2pa: 'C2PA 技術規範 2.2',
      iptc: 'IPTC Digital Source Type 詞彙表',
    },
  },
  ja: {
    title: 'AI判定の違い：メタデータ証拠 vs 確率スコア分類器（Hive・SynthID比較）| AICheck365',
    description:
      'AI判定ツールで「87% AI」と出るものと、署名やフィールドを示すものは何が違うのか。C2PAなどのメタデータ証拠、Hiveのような分類器、SynthIDの仕組みと弱点、使う順番を解説します。',
    home: 'ホーム',
    blog: 'ブログ',
    crumb: 'AI判定の違い',
    h1: 'AI判定の違い：メタデータの証拠、分類器の確率、SynthIDを比べる',
    meta: '2027-01-01 公開 · 約6分 · サンプル検証日 2027-01-01',
    lead: '同じ画像を2つのAI判定ツールに入れたら、片方は「87% AI」、もう片方は「シグナルなし」。どちらかが壊れているとは限りません。答えている質問が違うだけです。この2つを混同すると、本物の写真を偽物と決めつけたり、AI画像を見逃したりします。',
    directHeading: '結論',
    direct:
      'メタデータの確認は「作成の記録がファイルに残っているか」を調べ、見つけた記録をそのまま見せます。分類器は「学習したAI画像に似ているか」を調べ、確率を返します。透かしの確認は、特定の見えない印があるかだけを調べます。まず検証できる記録を見て、記録が消えていたら透かし、分類器のスコアは参考程度に使うのがおすすめです。',
    compareHeading: '3つの方式を比べる',
    compareColumns: [
      '',
      'メタデータの証拠（AICheck365）',
      'AI分類器（Hiveなど）',
      '透かしの確認（SynthID Detector）',
    ],
    compareRows: [
      [
        '読むもの',
        'C2PA、EXIF/XMP、PNGテキスト、MP4のフィールドとSEIマーカー、ID3・WAVのタグ',
        'モデルが学習した画像や映像の特徴',
        '生成ツールが画像・動画・音声に埋め込んだ見えない印',
      ],
      [
        '返ってくるもの',
        '一致したフィールドとその値、証拠としての強さ',
        'Hiveのドキュメントでは、AI生成かどうかの0〜1のスコアと推定される生成ツール。画像にC2PAがあればそれも返す',
        '検出か未検出か。動画と音声は該当区間も表示',
      ],
      [
        'ファイルの行き先',
        'ブラウザの中だけ',
        'サービス側。Hiveのウェブツールはアップロードかメディアの URL を受け付ける',
        'ログインしてGoogleへ送信。結果を返した後に削除するとGoogleは説明',
      ],
      [
        'スクリーンショットや転載の後',
        '記録が消えるため、たいてい何も見つからない',
        'スコアは出るが、圧縮の影響を受けることがある',
        'フィルターや非可逆圧縮に耐える設計',
      ],
      [
        '弱点',
        'メタデータが消えたコピー、もともと記録を書かないツール',
        'どちらの方向にも間違える可能性があり、理由が分からない',
        'SynthIDを使わないツール。Googleの発表で挙がっているのは自社、OpenAI、NVIDIA、Kakao、Apple',
      ],
    ],
    scoreHeading: '「87% AI」だけでは証拠にならない理由',
    score: [
      '確率はモデルの自信の度合いで、ファイルに書かれた事実ではありません。同じ画像でも分類器によって答えが割れることがあり、新しい生成ツールや大きな加工で数値は動きます。根拠を確かめたくても、開いて見られるフィールドがありません。',
      '分類器が役に立たないという話ではありません。記録が消えていて、生成ツールも印を残さない画像について何か言えるのは、3つのうち分類器だけです。Hiveのドキュメントも、一つの値ではなく結果全体を見るよう勧めています。困るのは、スコアを証明として扱うことです。',
    ],
    printsHeading: 'AICheck365の画面に出るもの',
    printsIntro:
      'パーセント表示はありません。結果は4つの状態のどれかになり、その下に一致したフィールドが並びます。サンプルはトップページで試せます。',
    printsColumns: ['結果', 'サンプル', '見つかったもの'],
    prints: [
      [
        '検証可能な出所資格情報が見つかりました',
        'Adobe FireflyのJPEG、Google VeoのMP4',
        '有効なC2PA署名と digitalSourceType: trainedAlgorithmicMedia。Veoの動画にはMP4フィールド ©too: Google もある',
      ],
      [
        'AI関連メタデータが見つかりました',
        'ComfyUIのPNG',
        'prompt と workflow のテキストチャンク。情報は多いが署名がなく、誰でも書き換えられる',
      ],
      [
        '識別可能な出所シグナルは見つかりませんでした',
        '普通の写真、スクリーンショット',
        '何もなし。「人が作った」という意味ではない',
      ],
      [
        '出所の主張を完全に検証できませんでした',
        '改ざんしたJPEG',
        'C2PAマニフェストはあるが、内容のハッシュがファイルと一致しない',
      ],
    ],
    limitsHeading: 'AICheck365にできないこと',
    limits: [
      'C2PA署名が有効でファイルと一致するかは確認できます。ただし信頼できる署名者のリストは持たないため、「有効」とは言えても「信頼済み」とは表示しません。',
      'SynthIDは読めません。「SynthIDを適用した」というC2PA内の記載を表示できるだけです。',
      '弱い統計的なチェックが2つあります。動画の最初の確認で何も見つからなかった場合だけ、最大3フレーム（通常は25%、50%、75%の位置）の抽出を試み、オープンソース系の見えない透かし（DWT-DCT）だけを探します。非圧縮の16-bit PCM WAVで、音声のサンプル数が足りる場合は、簡単なスペクトル検査をします。どちらも推測の手がかりとして表示します。',
      '顔、手、光、動きの不自然さは判定しません。',
    ],
    googleHeading: 'GeminiとSynthID Detectorでは調べる範囲が違う',
    google: [
      [
        'Gemini',
        '画像・動画・音声を1つアップロードし、Google AIで作られたものか尋ねます。Googleのヘルプによると、Geminiが今のところ認識できるのはGoogle自社のAIツールで作られたコンテンツのSynthIDだけなので、提携企業のファイルでは検出されないことがあります。ログインが必要で、上限は1ファイル100 MB、動画は90秒未満です。',
      ],
      [
        'GeminiでのContent Credentials確認',
        'GeminiはC2PAのContent Credentialsも読めます。使えるのは gemini.google.com とAndroidアプリで、iOSアプリは今後対応予定とされています。対象はC2PAの適合製品リストにある製品が付けたバージョン2.2以降で、古いものやリスト外のものは認められない場合があります。Googleは、Content Credentialsが示すのは出所と編集履歴で、AI生成だと断定するものではないとも説明しています。',
      ],
      [
        'SynthID Detector',
        'synthid.com にある別のサイトで、Googleと提携企業のファイルに入ったSynthIDの透かしを調べます。Googleの発表にContent Credentialsへの言及はないため、そちらはGeminiかC2PA検証ツールで確認してください。',
      ],
      [
        '透かしが見つからなかったとき',
        'どちらのツールでも、このコピーから対応するSynthIDが見つからなかったという意味にすぎません。別のAIで作られた可能性は残ります。',
      ],
    ],
    workflowHeading: '確認する順番',
    workflow: [
      [
        'まず手元でファイルを読む',
        '数秒で終わり、アップロードも不要です。AI生成と宣言した有効な署名があれば、多くの場合ここで決着します。',
      ],
      [
        '記録がなければSynthIDを確認',
        'GoogleかSynthID提携企業のツールで作られた可能性があるときに有効です。提携企業のツールならSynthID Detector、GoogleのツールだけならGeminiでも確認できます。どちらもファイルをGoogleに送信します。',
      ],
      [
        '最初の投稿を探す',
        '画像検索や元の投稿のほうが、別の判定ツールより早く答えにたどり着くこともあります。',
      ],
      [
        '分類器のスコアは最後に',
        '2つ以上で試し、日付とどのコピーを調べたかを残します。スコアだけで人を責めないでください。',
      ],
    ],
    ctaLead:
      'ファイルがあるなら、どんな記録が残っているか見てみましょう。ブラウザの外には出ません。',
    ctas: [
      ['/ja/ai-image-checker/', 'AI画像・写真判定ツール'],
      ['/ja/ai-illust-checker/', 'AIイラスト判定ツール'],
    ],
    faqHeading: 'よくある質問',
    faq: [
      [
        'どの方式がいちばん正確ですか？',
        '失敗するファイルがそれぞれ違うので、一つの数字では比べられません。AI生成を宣言した有効な署名は、どのスコアよりも強い証拠です。一方、記録が消えたコピーではメタデータの確認は何も読めず、分類器のほうが参考になることもあります。',
      ],
      [
        '分類器は90% AI、AICheck365は「見つかりません」。どちらが正しい？',
        'どちらも間違っていない場合があります。コピーから記録が消えたのかもしれませんし、分類器の誤判定かもしれません。元ファイルをもらうか、SynthIDを確認してから判断してください。',
      ],
      [
        'メタデータは偽造できますか？',
        '署名のないものは可能です。EXIF、XMP、PNGテキストは簡単に書き換えられます。C2PA署名は書き換えると検証に失敗しますが、マニフェストごと削除することはできます。',
      ],
      [
        'Hiveもメタデータを読みますか？',
        '画像なら読みます。ドキュメントによると、画像にC2PAがあればモデルのスコアと一緒に返します。動画については同じ記載がありません。メタデータは削除や改ざんができるとも注意しています。',
      ],
      [
        'AICheck365はAIモデルを使っていますか？',
        'いいえ。フィールドの解析、C2PA署名の検証、決まったルールの適用だけを、ブラウザ内で行います。',
      ],
    ],
    relatedHeading: '関連ガイド',
    related: [
      ['/ja/', 'AI画像・動画判定ツール'],
      ['/ja/blog/what-is-c2pa/', 'C2PAとは'],
      ['/ja/blog/how-to-detect-ai-images/', 'AI画像の見分け方'],
      ['/ja/tools/c2pa-validator/', 'C2PA検証ツール'],
      ['/ja/methodology/', '証拠の強さの決め方'],
    ],
    sourcesHeading: '参考資料',
    sourceNotes: {
      hiveDocs: 'Hive APIドキュメント：画像・動画の検出（2027-01-01閲覧）',
      hiveWeb: 'Hive：AI生成コンテンツ検出のウェブツール（2027-01-01閲覧）',
      synthid: 'SynthID Detector',
      synthidLaunch: 'Google：SynthID Detectorの一般公開と提携先（2026-10-07公開、その後更新）',
      geminiVerify: 'Google：GeminiでAI生成の画像・動画・音声を確認する（2027-01-01閲覧）',
      c2pa: 'C2PA技術仕様 2.2',
      iptc: 'IPTC Digital Source Type 用語集',
    },
  },
};

export const GUIDE_LANGS = Object.keys(GUIDE);
