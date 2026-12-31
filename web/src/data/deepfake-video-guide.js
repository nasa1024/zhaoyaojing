// Copy for the "how to verify a suspected deepfake video" guide. The existing
// how-to-detect-ai-videos guide covers fully generated clips; this one covers
// footage of real people whose face, voice or context may be faked.
// Visual cues follow MIT Media Lab's Detect Fakes list; tool limits come from
// the vendors' own help pages (checked 2026-12-26).
export const SLUG = 'how-to-verify-deepfake-video';
export const PUBLISHED_AT = '2026-12-26';
export const UPDATED_AT = '2026-12-26';

export const SOURCES = {
  mit: 'https://www.media.mit.edu/projects/detect-fakes/overview/',
  invid: 'https://www.invid-project.eu/tools-and-services/invid-verification-plugin/',
  gemini: 'https://support.google.com/gemini/answer/16722517',
  youtube: 'https://support.google.com/youtube/answer/14328491',
  c2pa: 'https://spec.c2pa.org/specifications/specifications/2.2/index.html',
};

export const GUIDE = {
  en: {
    title: 'How to Verify a Deepfake Video: 5 Checks | AICheck365',
    description:
      'Suspect a deepfake video? Check the source, search the keyframes, read the file’s metadata, then look at face and lip sync. What each check proves and where it fails.',
    home: 'Home',
    blog: 'Blog',
    crumb: 'Verify a deepfake video',
    h1: 'How to verify a suspected deepfake video',
    meta: 'Updated 2026-12-26 · About 6 minutes',
    lead: 'A deepfake puts a real person’s face or voice into something they never said or did. That makes it a different problem from a clip generated entirely by Sora or Veo: most of the footage may be genuine, and the file often carries no AI label. So the order of checks matters. Start with where the video came from, and leave the pixel-peeping for last.',
    directHeading: 'Short answer',
    direct:
      'Find the earliest upload and compare it with the version you have. Then run a reverse image search on a few keyframes, and check the original file for C2PA, generator metadata and watermarks. Watch the face and mouth last. If the clip asks for money or a password, contact the person on a number you already have before doing any of this.',
    stepsHeading: 'Five checks, in order',
    steps: [
      [
        'Trace the first upload',
        'Who posted it first, and when? A clip that appears only on reposting accounts, with no longer version anywhere, deserves suspicion. If a public figure said something newsworthy, their own channel or a news agency will normally have it too.',
      ],
      [
        'Reverse search the keyframes',
        'The InVID-WeVerify browser plugin splits a video into keyframes that you can search on Google, Yandex, TinEye and Baidu. This is how you find the original interview that a fake was built on. Compare the two versions side by side.',
      ],
      [
        'Read the file, if you can get the original',
        'Drop the MP4 or MOV into the AI video detector. It looks for C2PA manifests, tool names in the container, SEI markers and known watermarks. A hit is useful evidence. An empty result is normal for face swaps and says nothing either way.',
      ],
      [
        'Check for an invisible watermark',
        'If the clip may come from a Google tool, Gemini can check it for SynthID. Google’s limits are 100 MB per file and less than 90 seconds per video. SynthID Detector at synthid.com also covers partner companies such as OpenAI.',
      ],
      [
        'Watch the face, slowly',
        'Play it at quarter speed with the sound on, then again with the sound off. Use the table below, and treat what you see as a reason to dig further. It is not a verdict.',
      ],
    ],
    tellsHeading: 'What to look for in the face and voice',
    tellsIntro:
      'These cues come from MIT Media Lab’s Detect Fakes project. MIT also points out that there is no single tell-tale sign, and good fakes can pass all of them.',
    tells: [
      [
        'Cheeks and forehead',
        'Skin that is too smooth or too wrinkled, or that looks a different age from the hair and eyes.',
      ],
      [
        'Eyes, brows and glasses',
        'Shadows in the wrong place. Glare on glasses that does not move when the head does.',
      ],
      ['Blinking', 'Too much, or hardly any.'],
      [
        'Lips',
        'Mouth shapes that drift from the sound, most visible on sounds that close the lips, such as p, b and m.',
      ],
      ['Facial hair and moles', 'Edges that flicker or vanish when the head turns.'],
    ],
    toolsHeading: 'Which tool answers which question',
    toolsColumns: ['Tool', 'Question it answers', 'What it cannot do'],
    tools: [
      [
        'InVID-WeVerify',
        'Has this footage appeared before?',
        'Tell you whether a brand-new clip is fake',
      ],
      [
        'AICheck365',
        'Does the file name the AI tool that made it?',
        'Spot a face swap that left no record in the file',
      ],
      [
        'Gemini / SynthID Detector',
        'Does it carry a SynthID watermark?',
        'Say anything about tools that do not use SynthID',
      ],
      [
        'Deepfake classifier',
        'Does the face look manipulated to a model?',
        'Explain why, or stay reliable on heavily compressed video',
      ],
    ],
    platformHeading: 'Do platform labels help?',
    platform:
      'A little. YouTube asks creators to disclose realistic altered or AI-made content and shows a label on those videos. It may also add a label itself when a file contains C2PA metadata. The system leans on creators being honest, so a missing label tells you nothing about a video posted to deceive.',
    faqHeading: 'FAQ',
    faq: [
      [
        'Can a free tool detect every deepfake?',
        'No. Metadata tools miss fakes that carry no label, watermark checks cover only some companies, and classifiers make mistakes in both directions. Use at least two methods that fail for different reasons, and give the source check the most weight.',
      ],
      [
        'Does AICheck365 detect face swaps?',
        'Not from the image itself. It reports provenance evidence stored in the file. If the face-swap tool or a later AI edit wrote C2PA or other metadata, you will see it. Many tools write nothing.',
      ],
      [
        'I got a video call or clip asking for money. What should I do?',
        'Stop and contact the person through a number or app you already used before. Do not use contact details given in the message. You can work out whether the video is fake afterwards.',
      ],
      [
        'Does a low-quality video mean it is fake?',
        'No. Compression blurs skin and breaks up edges in genuine footage too. It also hides the artifacts of a fake, so ask for a better copy before you judge.',
      ],
    ],
    ctaLead: 'Have the original file? Check it for AI provenance first. It stays in your browser.',
    cta: ['/en/ai-video-detector/', 'Free AI video detector online'],
    relatedHeading: 'Related guides',
    related: [
      ['/en/blog/how-to-detect-ai-videos/', 'How to tell if a video is AI generated'],
      ['/en/blog/synthid-detector/', 'How SynthID Detector works'],
      ['/en/tools/mp4-metadata-inspector/', 'MP4/MOV metadata inspector'],
    ],
    sourcesHeading: 'Sources',
    sourceNotes: {
      mit: 'MIT Media Lab: Detect Fakes',
      invid: 'InVID verification plugin',
      gemini: 'Google: verify AI-generated images, videos and audio',
      youtube: 'YouTube: disclosing altered or synthetic content',
      c2pa: 'C2PA Technical Specification 2.2',
    },
  },
  'zh-TW': {
    title: '如何查證 Deepfake 影片？5 個步驟 | AICheck365',
    description:
      '懷疑看到深偽（Deepfake）影片？先追來源、用關鍵影格反搜，再讀檔案 metadata，最後才看臉和嘴型。說明每一步能證明什麼、哪裡會失準。',
    home: '首頁',
    blog: '部落格',
    crumb: '查證 Deepfake 影片',
    h1: '如何查證疑似 Deepfake（深偽）的影片？',
    meta: '更新：2026-12-26 · 閱讀約 6 分鐘',
    lead: 'Deepfake 是把真人的臉或聲音放進他沒說過、沒做過的內容裡。它和 Sora、Veo 整段生成的影片不同：畫面大多可能是真的，檔案裡也常常沒有任何 AI 標記。所以查證的順序很重要，先查影片從哪裡來，最後才盯著畫面找破綻。',
    directHeading: '先說結論',
    direct:
      '找出最早上傳的版本，和你手上的影片對照。接著挑幾張關鍵影格做以圖搜圖，再檢查原始檔有沒有 C2PA、生成工具的 metadata 和浮水印。臉和嘴型放到最後看。如果影片要你匯款或提供密碼，先用你原本就有的電話聯絡本人，其他之後再說。',
    stepsHeading: '依序做這 5 個檢查',
    steps: [
      [
        '追到第一個上傳的人',
        '是誰先發的？什麼時候？如果只有轉發帳號有這段影片，而且到處找不到更長的版本，就要提高警覺。公眾人物若真的說了有新聞價值的話，本人頻道或通訊社通常也會有。',
      ],
      [
        '用關鍵影格反向搜尋',
        '瀏覽器外掛 InVID-WeVerify 可以把影片拆成關鍵影格，再丟到 Google、Yandex、TinEye 或百度搜尋。很多假影片是用舊專訪改的，這一步常能找到原片，兩邊一比就清楚。',
      ],
      [
        '拿得到原始檔，就讀檔案',
        '把 MP4 或 MOV 拖進 AI 影片檢測工具，它會找 C2PA、容器裡的工具名稱、SEI marker 和已知浮水印。有命中就是有用的證據。換臉影片查不到東西很正常，不能當成真或假的依據。',
      ],
      [
        '查隱形浮水印',
        '如果影片可能出自 Google 的工具，可以請 Gemini 檢查 SynthID。Google 的限制是單檔 100 MB、影片不到 90 秒。synthid.com 的 SynthID Detector 另外涵蓋 OpenAI 等合作公司。',
      ],
      [
        '最後慢慢看臉',
        '用 0.25 倍速開聲音看一次，再靜音看一次，對照下面的表。看到怪異的地方，代表值得再查，還不能算定論。',
      ],
    ],
    tellsHeading: '臉部和聲音要看哪裡',
    tellsIntro:
      '以下線索整理自 MIT Media Lab 的 Detect Fakes 計畫。MIT 也提醒，沒有任何單一特徵能一眼認出 Deepfake，做得好的假影片可能全部通過。',
    tells: [
      ['臉頰和額頭', '皮膚過度平滑或皺紋過多，看起來和頭髮、眼睛的年齡不搭。'],
      ['眼睛、眉毛和眼鏡', '陰影出現在不合理的位置；頭在動，鏡片反光卻沒跟著變。'],
      ['眨眼', '眨得太頻繁，或幾乎不眨。'],
      ['嘴唇', '嘴型和聲音對不上，在需要閉唇的音（ㄅ、ㄆ、ㄇ）最容易看出來。'],
      ['鬍子和痣', '轉頭時邊緣閃爍或突然消失。'],
    ],
    toolsHeading: '哪個工具回答哪個問題',
    toolsColumns: ['工具', '能回答的問題', '做不到的事'],
    tools: [
      ['InVID-WeVerify', '這段畫面以前出現過嗎？', '判斷全新的影片是真是假'],
      ['AICheck365', '檔案裡有沒有寫明是哪個 AI 工具做的？', '認出沒有留下紀錄的換臉'],
      ['Gemini／SynthID Detector', '有沒有 SynthID 浮水印？', '判斷沒採用 SynthID 的工具'],
      ['Deepfake 分類器', '模型覺得這張臉被動過手腳嗎？', '說明理由，或在壓縮嚴重的影片上保持準確'],
    ],
    platformHeading: '平台上的 AI 標籤有用嗎？',
    platform:
      '有一點用。YouTube 要求創作者揭露擬真的竄改或 AI 生成內容，並在影片上顯示標籤；檔案含有 C2PA metadata 時，平台也可能自動加註。但這套做法主要靠創作者誠實，存心騙人的影片不會自己標示，所以沒有標籤不代表是真的。',
    faqHeading: '常見問題',
    faq: [
      [
        '有免費工具能抓出所有 Deepfake 嗎？',
        '沒有。metadata 工具抓不到沒有標記的假影片，浮水印只涵蓋部分公司，分類器則兩種方向都會看錯。至少用兩種原理不同的方法，並把來源查證看得最重。',
      ],
      [
        'AICheck365 能偵測換臉嗎？',
        '不能從畫面判斷。它回報的是檔案裡的來源證據。如果換臉工具或後續的 AI 編輯寫入了 C2PA 或其他 metadata，你就會看到；很多工具什麼都不寫。',
      ],
      [
        '收到「親友」用影片或視訊借錢，怎麼辦？',
        '先停下來，用你以前就在用的電話或 App 聯絡本人，不要用訊息裡提供的聯絡方式。影片是真是假，可以之後再查。在台灣也可以撥打 165 反詐騙專線。',
      ],
      [
        '畫質很差是不是就代表造假？',
        '不是。壓縮也會讓真實影片的皮膚糊掉、邊緣破碎，同時還會蓋住假影片的破綻。先想辦法拿到更清楚的版本再判斷。',
      ],
    ],
    ctaLead: '手上有原始檔？先查檔案裡有沒有 AI 來源紀錄，檔案不會離開你的瀏覽器。',
    cta: ['/zh-TW/', '開啟 AI 影片檢測工具'],
    relatedHeading: '延伸閱讀',
    related: [
      ['/zh-TW/blog/how-to-detect-ai-videos/', '如何判斷 AI 生成影片'],
      ['/zh-TW/ai-image-checker/', 'AI 圖片辨識網站'],
      ['/zh-TW/blog/what-is-c2pa/', 'C2PA 是什麼'],
    ],
    sourcesHeading: '資料來源',
    sourceNotes: {
      mit: 'MIT Media Lab：Detect Fakes',
      invid: 'InVID 查證外掛',
      gemini: 'Google：驗證 AI 生成的圖片、影片和音訊',
      youtube: 'YouTube：揭露竄改或合成內容',
      c2pa: 'C2PA 技術規格 2.2',
    },
  },
  ja: {
    title: 'ディープフェイク動画の見分け方：5つの確認手順 | AICheck365',
    description:
      'ディープフェイクが疑わしい動画の確認手順。投稿元、キーフレーム検索、ファイルのメタデータ、顔と口の動きの順に調べ、各方法で分かることと限界を説明します。',
    home: 'ホーム',
    blog: 'ブログ',
    crumb: 'ディープフェイク動画の見分け方',
    h1: 'ディープフェイク動画の見分け方：何から確認すればいいか',
    meta: '更新：2026-12-26 · 約6分',
    lead: 'ディープフェイクは、実在する人の顔や声を使い、本人が言っていないことやしていないことを見せる動画です。Sora や Veo で丸ごと生成した動画とは事情が違います。映像の大半が本物のこともあり、ファイルにAIの記録がないことも珍しくありません。そのため、確認する順番が大切です。まず出どころを調べ、画面の粗探しは最後に回します。',
    directHeading: '結論',
    direct:
      '最初に投稿された動画を探し、手元の動画と見比べます。次に数枚のキーフレームを画像検索し、元ファイルがあれば C2PA、生成ツールのメタデータ、透かしを確認します。顔や口の動きを見るのはその後です。お金やパスワードを求める動画なら、何より先に、以前から知っている番号で本人に連絡してください。',
    stepsHeading: '確認の順番',
    steps: [
      [
        '最初の投稿を探す',
        '誰が、いつ最初に投稿したのかを調べます。転載アカウントにしかなく、長いバージョンも見つからない動画は要注意です。著名人の重要な発言なら、本人の公式チャンネルや通信社にもあるはずです。',
      ],
      [
        'キーフレームで画像検索する',
        'ブラウザ拡張の InVID-WeVerify は、動画をキーフレームに分割し、Google、Yandex、TinEye、Baidu で検索できます。過去のインタビューを加工した偽動画なら、元の映像が見つかることがあります。',
      ],
      [
        '元ファイルがあれば中身を読む',
        'MP4 や MOV を判定ツールに入れると、C2PA、コンテナ内のツール名、SEI マーカー、既知の透かしを確認できます。一致すれば有力な材料です。顔の入れ替えでは何も出ないことが多く、その結果だけでは本物とも偽物とも言えません。',
      ],
      [
        '不可視の透かしを調べる',
        'Google のツールで作られた可能性があれば、Gemini で SynthID を確認できます。上限は1ファイル 100 MB、動画は90秒未満です。synthid.com の SynthID Detector は、OpenAI など提携企業の透かしにも対応しています。',
      ],
      [
        '最後に顔をゆっくり見る',
        '0.25倍速で音ありと音なしの2回再生し、下の表と照らし合わせます。違和感は、さらに調べる理由にはなりますが、結論にはなりません。',
      ],
    ],
    tellsHeading: '顔と声で見るポイント',
    tellsIntro:
      'MIT メディアラボの Detect Fakes プロジェクトが挙げている手がかりです。MIT も「これさえ見れば分かる」という特徴はないとしており、出来のよい偽動画はすべてすり抜けることがあります。',
    tells: [
      ['頬と額', '肌がなめらかすぎる、しわが多すぎる、髪や目の年齢と合わない。'],
      ['目・眉・眼鏡', '影の位置が不自然。頭が動いても眼鏡の反射が変わらない。'],
      ['まばたき', '多すぎる、またはほとんどしない。'],
      ['唇', '口の形と音がずれる。唇を閉じるパ行・バ行・マ行で気づきやすい。'],
      ['ひげとほくろ', '顔の向きが変わると輪郭がちらつく、消える。'],
    ],
    toolsHeading: 'ツールごとに分かること',
    toolsColumns: ['ツール', '分かること', '分からないこと'],
    tools: [
      ['InVID-WeVerify', '同じ映像が過去に出回っていたか', '初めて出てきた動画の真偽'],
      ['AICheck365', 'ファイルに生成ツールの記録があるか', '記録を残さない顔の入れ替え'],
      [
        'Gemini / SynthID Detector',
        'SynthID の透かしがあるか',
        'SynthID を使わないツールで作られたか',
      ],
      [
        'ディープフェイク分類器',
        '顔に加工の特徴があるとモデルが見ているか',
        '判定の理由。強く圧縮された動画での信頼性も下がる',
      ],
    ],
    platformHeading: 'SNSの「AI生成」ラベルは当てになる？',
    platform:
      '参考にはなります。YouTube は、本物に見える改変コンテンツやAI生成コンテンツの開示を投稿者に求め、該当する動画にラベルを表示します。C2PA メタデータを含むファイルに自動でラベルを付けることもあります。ただし基本は自己申告です。だますつもりの投稿者は申告しないので、ラベルがなくても本物とは言えません。',
    faqHeading: 'よくある質問',
    faq: [
      [
        '無料ツールですべてのディープフェイクを見抜けますか？',
        'いいえ。メタデータを読むツールは記録のない偽動画を見逃し、透かしの確認は一部の企業にしか対応せず、分類器はどちらの方向にも間違えます。仕組みの違う方法を2つ以上使い、投稿元の確認を最も重視してください。',
      ],
      [
        'AICheck365 で顔の入れ替えを検出できますか？',
        '映像の見た目からは判定しません。表示するのは、ファイルに残った来歴の証拠です。加工ツールが C2PA などを書き込んでいれば見つかりますが、何も書き込まないツールも多くあります。',
      ],
      [
        '家族や知人の動画でお金を求められました。どうすればいいですか？',
        'いったん止めて、以前から使っている番号やアプリで本人に連絡してください。メッセージに書かれた連絡先は使わないこと。動画の真偽を調べるのはその後で構いません。',
      ],
      [
        '画質が悪い動画は偽物ですか？',
        'いいえ。本物でも圧縮すると肌がぼやけ、輪郭が崩れます。偽動画の粗も隠れるため、できるだけ画質のよいものを手に入れてから判断してください。',
      ],
    ],
    ctaLead:
      '元ファイルがあるなら、まずAIの生成記録が残っていないか確認できます。ファイルはブラウザの外に出ません。',
    cta: ['/ja/', 'AI動画判定ツールを開く'],
    relatedHeading: '関連ガイド',
    related: [
      ['/ja/blog/how-to-detect-ai-videos/', 'AI動画の見分け方'],
      ['/ja/ai-image-checker/', 'AI画像判定ツール'],
      ['/ja/blog/what-is-c2pa/', 'C2PA とは'],
    ],
    sourcesHeading: '参考資料',
    sourceNotes: {
      mit: 'MIT Media Lab：Detect Fakes',
      invid: 'InVID 検証プラグイン',
      gemini: 'Google：AI生成の画像・動画・音声の確認',
      youtube: 'YouTube：改変・合成コンテンツの開示',
      c2pa: 'C2PA 技術仕様 2.2',
    },
  },
  ko: {
    title: '딥페이크 영상 확인 방법: 5단계 판별 가이드 | AICheck365',
    description:
      '딥페이크가 의심되는 영상을 확인하는 순서입니다. 최초 게시자, 키프레임 검색, 파일 메타데이터, 얼굴과 입 모양 순으로 살펴보고 각 방법의 한계까지 설명합니다.',
    home: '홈',
    blog: '블로그',
    crumb: '딥페이크 영상 확인',
    h1: '딥페이크 영상 확인 방법: 무엇부터 봐야 할까',
    meta: '업데이트: 2026-12-26 · 약 6분',
    lead: '딥페이크는 실제 인물의 얼굴이나 목소리로 그 사람이 하지 않은 말과 행동을 만들어 낸 영상입니다. Sora나 Veo로 처음부터 끝까지 생성한 영상과는 다릅니다. 화면 대부분이 진짜일 수 있고, 파일에 AI 표시가 없는 경우도 많습니다. 그래서 순서가 중요합니다. 출처부터 확인하고, 화면에서 어색한 부분을 찾는 일은 마지막에 하세요.',
    directHeading: '짧은 답',
    direct:
      '가장 먼저 올라온 영상을 찾아 지금 가진 영상과 비교하세요. 그다음 키프레임 몇 장을 이미지로 검색하고, 원본 파일이 있으면 C2PA와 생성 도구 메타데이터, 워터마크를 확인합니다. 얼굴과 입 모양은 그 뒤에 봅니다. 돈이나 비밀번호를 요구하는 영상이라면 원래 알던 번호로 본인에게 먼저 연락하세요.',
    stepsHeading: '이 순서로 확인하세요',
    steps: [
      [
        '최초 게시자 찾기',
        '누가 언제 처음 올렸는지 확인합니다. 퍼 나르는 계정에만 있고 더 긴 버전을 찾을 수 없다면 의심해 볼 만합니다. 유명인의 중요한 발언이라면 본인 채널이나 통신사에도 있기 마련입니다.',
      ],
      [
        '키프레임 이미지 검색',
        '브라우저 확장 프로그램 InVID-WeVerify는 영상을 키프레임으로 나눠 Google, Yandex, TinEye, Baidu에서 검색하게 해 줍니다. 예전 인터뷰를 고쳐 만든 가짜라면 여기서 원본을 찾는 경우가 있습니다.',
      ],
      [
        '원본 파일이 있으면 파일 읽기',
        'MP4나 MOV를 판독기에 넣으면 C2PA, 컨테이너의 도구 이름, SEI 마커, 알려진 워터마크를 확인합니다. 일치하는 항목이 나오면 좋은 근거가 됩니다. 얼굴 합성 영상은 아무것도 나오지 않는 일이 흔하므로, 그 결과만으로 진위를 정할 수는 없습니다.',
      ],
      [
        '비가시 워터마크 확인',
        'Google 도구로 만든 영상 같다면 Gemini에서 SynthID를 확인할 수 있습니다. 파일은 100 MB 이하, 영상은 90초 미만이어야 합니다. synthid.com의 SynthID Detector는 OpenAI 같은 협력사의 워터마크도 다룹니다.',
      ],
      [
        '마지막으로 얼굴을 천천히 보기',
        '0.25배속으로 소리를 켜고 한 번, 끄고 한 번 재생하면서 아래 표와 비교하세요. 이상한 점은 더 조사할 이유일 뿐, 결론은 아닙니다.',
      ],
    ],
    tellsHeading: '얼굴과 목소리에서 볼 부분',
    tellsIntro:
      'MIT 미디어랩의 Detect Fakes 프로젝트가 정리한 단서입니다. MIT도 딥페이크를 한 번에 알아보는 단일 특징은 없다고 말합니다. 잘 만든 가짜는 모든 항목을 통과할 수 있습니다.',
    tells: [
      [
        '볼과 이마',
        '피부가 지나치게 매끈하거나 주름이 많고, 머리카락이나 눈과 나이가 맞지 않습니다.',
      ],
      ['눈, 눈썹, 안경', '그림자 위치가 어색합니다. 고개를 움직여도 안경 반사가 그대로입니다.'],
      ['눈 깜빡임', '너무 잦거나 거의 없습니다.'],
      ['입술', '입 모양과 소리가 어긋납니다. ㅁ, ㅂ, ㅍ처럼 입술을 닫는 소리에서 잘 보입니다.'],
      ['수염과 점', '고개를 돌릴 때 경계가 깜빡이거나 사라집니다.'],
    ],
    toolsHeading: '도구마다 답할 수 있는 질문',
    toolsColumns: ['도구', '알 수 있는 것', '알 수 없는 것'],
    tools: [
      ['InVID-WeVerify', '이 장면이 전에 나온 적이 있는지', '처음 나온 영상의 진위'],
      ['AICheck365', '파일에 AI 도구 기록이 있는지', '기록을 남기지 않은 얼굴 합성'],
      [
        'Gemini / SynthID Detector',
        'SynthID 워터마크가 있는지',
        'SynthID를 쓰지 않는 도구로 만들었는지',
      ],
      [
        '딥페이크 분류기',
        '모델이 보기에 얼굴이 조작됐는지',
        '판단 이유. 압축이 심한 영상에서는 신뢰도도 떨어짐',
      ],
    ],
    platformHeading: '플랫폼의 AI 라벨은 믿을 만할까?',
    platform:
      '참고는 됩니다. YouTube는 실제처럼 보이는 변형 콘텐츠나 AI 생성 콘텐츠를 공개하도록 요구하고 해당 영상에 라벨을 표시합니다. 파일에 C2PA 메타데이터가 있으면 직접 라벨을 붙이기도 합니다. 하지만 기본은 자진 신고입니다. 속이려는 사람은 신고하지 않으므로, 라벨이 없다고 진짜라는 뜻은 아닙니다.',
    faqHeading: '자주 묻는 질문',
    faq: [
      [
        '무료 도구로 모든 딥페이크를 찾을 수 있나요?',
        '아니요. 메타데이터 도구는 표시가 없는 가짜를 놓치고, 워터마크 확인은 일부 회사만 다루며, 분류기는 양쪽으로 틀릴 수 있습니다. 원리가 다른 방법을 두 가지 이상 쓰고 출처 확인에 가장 큰 비중을 두세요.',
      ],
      [
        'AICheck365로 얼굴 합성을 찾을 수 있나요?',
        '화면만 보고 판단하지는 않습니다. 파일에 저장된 출처 증거를 보여 줍니다. 합성 도구가 C2PA 같은 메타데이터를 남겼다면 확인할 수 있지만, 아무것도 남기지 않는 도구가 많습니다.',
      ],
      [
        '가족이나 지인이 영상으로 돈을 요구하면 어떻게 하나요?',
        '일단 멈추고, 전부터 쓰던 번호나 앱으로 본인에게 연락하세요. 메시지에 적힌 연락처는 쓰지 마세요. 영상이 가짜인지는 그다음에 따져도 됩니다.',
      ],
      [
        '화질이 나쁘면 가짜인가요?',
        '아닙니다. 진짜 영상도 압축하면 피부가 뭉개지고 윤곽이 깨집니다. 가짜의 흔적도 함께 가려지므로 더 선명한 영상을 구한 뒤 판단하세요.',
      ],
    ],
    ctaLead:
      '원본 파일이 있나요? AI 생성 기록이 남아 있는지 먼저 확인하세요. 파일은 브라우저를 벗어나지 않습니다.',
    cta: ['/ko/', 'AI 영상 판독기 열기'],
    relatedHeading: '관련 가이드',
    related: [
      ['/ko/blog/how-to-detect-ai-videos/', 'AI 영상 판별 방법'],
      ['/ko/ai-image-checker/', 'AI 사진·그림 판독기'],
      ['/ko/blog/what-is-c2pa/', 'C2PA란?'],
    ],
    sourcesHeading: '참고 자료',
    sourceNotes: {
      mit: 'MIT 미디어랩: Detect Fakes',
      invid: 'InVID 검증 플러그인',
      gemini: 'Google: AI 생성 이미지·영상·오디오 확인',
      youtube: 'YouTube: 변형 또는 합성 콘텐츠 공개',
      c2pa: 'C2PA 기술 사양 2.2',
    },
  },
  de: {
    title: 'Deepfake-Video erkennen: 5 Prüfschritte | AICheck365',
    description:
      'Verdacht auf ein Deepfake-Video? Erst Quelle und Keyframes prüfen, dann die Metadaten der Datei, zuletzt Gesicht und Lippen. Mit den Grenzen jeder Methode.',
    home: 'Startseite',
    blog: 'Blog',
    crumb: 'Deepfake-Video prüfen',
    h1: 'Deepfake-Video erkennen: So prüfen Sie einen Verdacht',
    meta: 'Aktualisiert: 2026-12-26 · etwa 6 Minuten',
    lead: 'Ein Deepfake legt einer echten Person Worte oder Handlungen unter, die es nie gab. Das ist ein anderes Problem als ein Clip, der komplett aus Sora oder Veo stammt: Der größte Teil der Aufnahme kann echt sein, und oft fehlt in der Datei jeder KI-Hinweis. Deshalb zählt die Reihenfolge. Prüfen Sie zuerst die Herkunft und suchen Sie erst am Ende nach Bildfehlern.',
    directHeading: 'Kurz gesagt',
    direct:
      'Suchen Sie den ersten Upload und vergleichen Sie ihn mit Ihrer Version. Starten Sie dann eine Bildersuche mit einigen Keyframes und prüfen Sie die Originaldatei auf C2PA, Generator-Metadaten und Wasserzeichen. Gesicht und Lippen kommen zuletzt. Fordert das Video Geld oder ein Passwort, rufen Sie zuerst die Person unter einer Nummer an, die Sie schon kennen.',
    stepsHeading: 'Fünf Schritte in dieser Reihenfolge',
    steps: [
      [
        'Den ersten Upload finden',
        'Wer hat das Video zuerst veröffentlicht, und wann? Wenn es nur auf Repost-Konten auftaucht und nirgends eine längere Fassung existiert, ist Skepsis angebracht. Wichtige Aussagen bekannter Personen finden sich meist auch auf deren Kanal oder bei einer Nachrichtenagentur.',
      ],
      [
        'Keyframes rückwärts suchen',
        'Das Browser-Plugin InVID-WeVerify zerlegt ein Video in Keyframes, die Sie bei Google, Yandex, TinEye und Baidu suchen können. So lässt sich oft das alte Interview finden, aus dem eine Fälschung gebaut wurde.',
      ],
      [
        'Die Originaldatei auslesen',
        'Legen Sie die MP4- oder MOV-Datei in den Detektor. Er sucht nach C2PA, Tool-Namen im Container, SEI-Markern und bekannten Wasserzeichen. Ein Treffer ist ein brauchbarer Beleg. Bei Face-Swaps bleibt das Ergebnis häufig leer, und das sagt weder „echt“ noch „falsch“.',
      ],
      [
        'Nach unsichtbaren Wasserzeichen suchen',
        'Könnte der Clip aus einem Google-Tool stammen, prüft Gemini ihn auf SynthID. Google erlaubt höchstens 100 MB pro Datei und Videos unter 90 Sekunden. Der SynthID Detector auf synthid.com deckt auch Partner wie OpenAI ab.',
      ],
      [
        'Zum Schluss das Gesicht ansehen',
        'Spielen Sie das Video mit viertel Geschwindigkeit ab, einmal mit und einmal ohne Ton. Nutzen Sie die Tabelle unten. Auffälligkeiten sind ein Grund, weiter zu prüfen, aber noch kein Urteil.',
      ],
    ],
    tellsHeading: 'Worauf Sie bei Gesicht und Stimme achten',
    tellsIntro:
      'Diese Hinweise stammen aus dem Projekt Detect Fakes des MIT Media Lab. Auch das MIT betont, dass es kein einzelnes verräterisches Merkmal gibt. Gute Fälschungen können alle Punkte bestehen.',
    tells: [
      [
        'Wangen und Stirn',
        'Die Haut ist zu glatt oder zu faltig und passt im Alter nicht zu Haaren und Augen.',
      ],
      [
        'Augen, Brauen, Brille',
        'Schatten liegen falsch. Reflexe auf der Brille bleiben gleich, obwohl sich der Kopf bewegt.',
      ],
      ['Blinzeln', 'Zu oft oder fast nie.'],
      ['Lippen', 'Mundform und Ton laufen auseinander, gut sichtbar bei P, B und M.'],
      ['Bart und Muttermale', 'Kanten flackern oder verschwinden, wenn sich der Kopf dreht.'],
    ],
    toolsHeading: 'Welches Werkzeug welche Frage beantwortet',
    toolsColumns: ['Werkzeug', 'Beantwortet', 'Kann nicht'],
    tools: [
      [
        'InVID-WeVerify',
        'Gab es dieses Material schon einmal?',
        'Ein völlig neues Video als echt oder falsch einstufen',
      ],
      [
        'AICheck365',
        'Nennt die Datei das KI-Tool, das sie erzeugt hat?',
        'Einen Face-Swap erkennen, der keine Spur in der Datei hinterlässt',
      ],
      [
        'Gemini / SynthID Detector',
        'Trägt das Video ein SynthID-Wasserzeichen?',
        'Etwas über Tools ohne SynthID aussagen',
      ],
      [
        'Deepfake-Klassifikator',
        'Wirkt das Gesicht auf ein Modell manipuliert?',
        'Den Grund nennen oder bei starker Kompression zuverlässig bleiben',
      ],
    ],
    platformHeading: 'Helfen die KI-Labels der Plattformen?',
    platform:
      'Ein wenig. YouTube verlangt, dass realistisch wirkende veränderte oder KI-erzeugte Inhalte offengelegt werden, und zeigt dann ein Label. Enthält eine Datei C2PA-Metadaten, kann YouTube das Label auch selbst setzen. Im Kern beruht das System auf ehrlichen Angaben. Wer täuschen will, macht keine, deshalb ist ein fehlendes Label kein Echtheitsbeweis.',
    faqHeading: 'Häufige Fragen',
    faq: [
      [
        'Erkennt ein kostenloses Tool jedes Deepfake?',
        'Nein. Metadaten-Tools übersehen Fälschungen ohne Kennzeichnung, Wasserzeichen decken nur einige Anbieter ab, und Klassifikatoren irren sich in beide Richtungen. Nutzen Sie mindestens zwei Methoden mit unterschiedlichen Schwächen und gewichten Sie die Quelle am stärksten.',
      ],
      [
        'Erkennt AICheck365 Face-Swaps?',
        'Nicht anhand des Bildes. Angezeigt werden Herkunftsbelege aus der Datei. Hat das Tool C2PA oder andere Metadaten geschrieben, sehen Sie das. Viele schreiben nichts.',
      ],
      [
        'Ein Video eines Angehörigen bittet um Geld. Was tun?',
        'Halten Sie inne und melden Sie sich bei der Person über eine Nummer oder App, die Sie schon vorher genutzt haben. Verwenden Sie keine Kontaktdaten aus der Nachricht. Ob das Video gefälscht ist, können Sie danach klären.',
      ],
      [
        'Ist ein Video mit schlechter Qualität ein Deepfake?',
        'Nein. Kompression verwischt auch in echten Aufnahmen Haut und Kanten. Sie verdeckt aber ebenso die Fehler einer Fälschung. Besorgen Sie sich möglichst eine bessere Kopie.',
      ],
    ],
    ctaLead:
      'Sie haben die Originaldatei? Prüfen Sie zuerst, ob sie einen KI-Herkunftsnachweis enthält. Sie bleibt in Ihrem Browser.',
    cta: ['/de/', 'KI-Video-Detektor öffnen'],
    relatedHeading: 'Weitere Anleitungen',
    related: [
      ['/de/blog/how-to-detect-ai-videos/', 'KI-Videos erkennen'],
      ['/de/tools/mp4-metadata-inspector/', 'MP4/MOV-Metadaten prüfen'],
      ['/de/blog/what-is-c2pa/', 'Was ist C2PA?'],
    ],
    sourcesHeading: 'Quellen',
    sourceNotes: {
      mit: 'MIT Media Lab: Detect Fakes',
      invid: 'InVID-Verifikations-Plugin',
      gemini: 'Google: KI-generierte Bilder, Videos und Audio prüfen',
      youtube: 'YouTube: veränderte oder synthetische Inhalte offenlegen',
      c2pa: 'Technische Spezifikation C2PA 2.2',
    },
  },
  es: {
    title: 'Cómo saber si un video es deepfake: 5 pasos | AICheck365',
    description:
      '¿Sospechas que un video es un deepfake? Busca el origen y los fotogramas, lee los metadatos y mira al final la cara y los labios. Qué prueba cada paso y qué no.',
    home: 'Inicio',
    blog: 'Blog',
    crumb: 'Verificar un deepfake',
    h1: 'Cómo saber si un video es deepfake',
    meta: 'Actualizado: 2026-12-26 · Unos 6 minutos',
    lead: 'Un deepfake usa la cara o la voz de una persona real para mostrarla diciendo o haciendo algo que nunca ocurrió. No es lo mismo que un clip creado por completo con Sora o Veo: casi toda la grabación puede ser auténtica y el archivo muchas veces no lleva ninguna etiqueta de IA. Por eso importa el orden. Empieza por el origen y deja la búsqueda de fallos en la imagen para el final.',
    directHeading: 'Respuesta corta',
    direct:
      'Busca la primera publicación y compárala con tu copia. Después haz una búsqueda inversa con varios fotogramas y revisa si el archivo original tiene C2PA, metadatos de un generador o marcas de agua. La cara y los labios se miran al final. Si el video te pide dinero o una contraseña, antes de nada llama a la persona a un número que ya tuvieras.',
    stepsHeading: 'Cinco comprobaciones, en este orden',
    steps: [
      [
        'Encuentra la primera publicación',
        '¿Quién lo subió primero y cuándo? Si solo aparece en cuentas que republican y no existe una versión más larga, desconfía. Cuando una figura pública dice algo importante, lo normal es que también esté en su canal o en una agencia de noticias.',
      ],
      [
        'Busca los fotogramas clave',
        'La extensión InVID-WeVerify divide un video en fotogramas que puedes buscar en Google, Yandex, TinEye y Baidu. Así se localiza muchas veces la entrevista antigua con la que se fabricó el montaje.',
      ],
      [
        'Lee el archivo original, si lo consigues',
        'Suelta el MP4 o MOV en el detector de videos IA. Busca C2PA, nombres de herramientas en el contenedor, marcadores SEI y marcas de agua conocidas. Una coincidencia es una buena prueba. En los cambios de cara es habitual no encontrar nada, y eso no confirma ni descarta la falsificación.',
      ],
      [
        'Comprueba si hay una marca de agua invisible',
        'Si el clip puede venir de una herramienta de Google, Gemini lo revisa en busca de SynthID. Los límites son 100 MB por archivo y menos de 90 segundos por video. SynthID Detector, en synthid.com, cubre además a socios como OpenAI.',
      ],
      [
        'Mira la cara despacio',
        'Reproduce el video a un cuarto de velocidad, una vez con sonido y otra sin él, y usa la tabla de abajo. Si algo no encaja, tienes un motivo para seguir investigando, no una conclusión.',
      ],
    ],
    tellsHeading: 'En qué fijarse en la cara y la voz',
    tellsIntro:
      'Son las pistas del proyecto Detect Fakes, del MIT Media Lab. El propio MIT advierte de que no existe una señal única que delate un deepfake, y uno bien hecho puede superarlas todas.',
    tells: [
      [
        'Mejillas y frente',
        'Piel demasiado lisa o demasiado arrugada, o con una edad que no cuadra con el pelo y los ojos.',
      ],
      [
        'Ojos, cejas y gafas',
        'Sombras donde no deberían estar. Reflejos en las gafas que no cambian al mover la cabeza.',
      ],
      ['Parpadeo', 'Demasiado, o casi ninguno.'],
      [
        'Labios',
        'La boca no sigue al sonido. Se nota más en las letras que cierran los labios: p, b y m.',
      ],
      ['Barba y lunares', 'Bordes que parpadean o desaparecen al girar la cabeza.'],
    ],
    toolsHeading: 'Qué pregunta responde cada herramienta',
    toolsColumns: ['Herramienta', 'Qué responde', 'Qué no puede hacer'],
    tools: [
      [
        'InVID-WeVerify',
        '¿Estas imágenes ya habían circulado?',
        'Decirte si un video totalmente nuevo es falso',
      ],
      [
        'AICheck365',
        '¿El archivo indica con qué IA se hizo?',
        'Detectar un cambio de cara que no dejó rastro en el archivo',
      ],
      [
        'Gemini / SynthID Detector',
        '¿Lleva la marca de agua SynthID?',
        'Decir algo sobre herramientas que no usan SynthID',
      ],
      [
        'Clasificador de deepfakes',
        '¿Un modelo cree que la cara está manipulada?',
        'Explicar el motivo o ser fiable con video muy comprimido',
      ],
    ],
    platformHeading: '¿Sirven las etiquetas de IA de las plataformas?',
    platform:
      'Algo ayudan. YouTube pide a los creadores que declaren el contenido realista alterado o hecho con IA y muestra una etiqueta en esos videos. También puede añadirla por su cuenta si el archivo contiene metadatos C2PA. Pero el sistema depende sobre todo de la honestidad de quien publica. Quien quiere engañar no lo declara, así que la falta de etiqueta no prueba nada.',
    faqHeading: 'Preguntas frecuentes',
    faq: [
      [
        '¿Hay una herramienta gratis que detecte todos los deepfakes?',
        'No. Las que leen metadatos no ven los montajes sin etiqueta, las marcas de agua solo cubren a algunas empresas y los clasificadores se equivocan en ambos sentidos. Usa al menos dos métodos que fallen por motivos distintos y dale más peso al origen.',
      ],
      [
        '¿AICheck365 detecta cambios de cara?',
        'A partir de la imagen, no. Muestra las pruebas de procedencia que guarda el archivo. Si la herramienta escribió C2PA u otros metadatos, los verás. Muchas no escriben nada.',
      ],
      [
        'Un familiar me pide dinero en un video. ¿Qué hago?',
        'Para y contacta con esa persona por un número o una aplicación que ya usaras antes. No uses los datos de contacto del mensaje. Ya habrá tiempo de averiguar si el video es falso.',
      ],
      [
        '¿Un video de mala calidad es un deepfake?',
        'No. La compresión también emborrona la piel y rompe los bordes en grabaciones reales. Además oculta los fallos de un montaje, así que intenta conseguir una copia mejor antes de juzgar.',
      ],
    ],
    ctaLead:
      '¿Tienes el archivo original? Mira primero si guarda un registro de IA. No sale de tu navegador.',
    cta: ['/es/detector-de-videos-ia/', 'Abrir el detector de videos IA'],
    relatedHeading: 'Guías relacionadas',
    related: [
      ['/es/blog/how-to-detect-ai-videos/', 'Cómo saber si un video es IA'],
      ['/es/detector-de-imagenes-ia/', 'Detector de imágenes IA'],
      ['/es/blog/what-is-c2pa/', 'Qué es C2PA'],
    ],
    sourcesHeading: 'Fuentes',
    sourceNotes: {
      mit: 'MIT Media Lab: Detect Fakes',
      invid: 'Complemento de verificación InVID',
      gemini: 'Google: verificar imágenes, videos y audio generados con IA',
      youtube: 'YouTube: declarar contenido alterado o sintético',
      c2pa: 'Especificación técnica C2PA 2.2',
    },
  },
};

export const GUIDE_LANGS = Object.keys(GUIDE);
