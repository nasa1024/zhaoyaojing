import { OG_LOCALE } from '/scripts/client-helpers.js';

// ─── Translations ───────────────────────────────────────────────
const translations = {
  // ── Simplified Chinese ──────────────────────────────────────────
  'zh-CN': {
    'nav.tool': '检测工具',
    'nav.platforms': '平台指南',
    'nav.tools': '工具',
    'nav.blog': '知识库',
    'nav.about': '关于',
    'nav.privacy': '隐私政策',
    'nav.terms': '服务条款',
    'nav.contact': '联系',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · 图片/视频仅在本地浏览器分析，不上传服务器`,
    'page.title': 'AICheck365 · AI 图片/视频检测 | 免费识别 AI 生成内容',
    'page.description':
      '在浏览器本地检测图片/视频里的 AI 来源线索。支持 EXIF、XMP、C2PA、PNG 文本块、MP4/MOV 元数据和视频帧水印线索，不上传文件。',
    eyebrow: 'AI 图片/视频来源检测',
    'hero.h1': 'AI 图片/视频检测：别问它像不像，看它留下了什么',
    'hero.lead':
      '拖入原始图片或视频。AICheck365 会检查 C2PA、EXIF、XMP、PNG 文本、生成参数和视频容器中的来源线索。',
    'hero.privacy': '文件在你的浏览器中处理，不会离开你的设备。',
    'hero.cta.primary': '拖入原始文件',
    'hero.cta.secondary': '先拆一个真实样本',
    'metric.uploads.value': '0',
    'metric.uploads.label': '服务器上传',
    'metric.local.value': '100%',
    'metric.local.label': '本地运行',
    'trust.privacy': '隐私优先',
    'trust.privacy.desc': '文件只在当前浏览器内读取',
    'trust.original': '适合原图检测',
    'trust.original.desc': '保留元数据的原始文件命中率更高',
    'trust.explain': '结果可解释',
    'trust.explain.desc': '列出命中的字段和置信度',
    notice:
      '<strong>重要提示：</strong>这不是万能 AI 鉴定器。它只读取当前文件里还保留的 EXIF / XMP / C2PA / PNG 文本块 / MP4/MOV 元数据 / 文件名等线索。视频帧分析会在本地浏览器执行，可能较慢。经过社交平台压缩、截图或重新导出的文件，很多信号会消失。',
    'upload.title': '上传图片/视频',
    'upload.subtitle': '选择图片或视频后点击检测。所有分析都在本机完成，视频帧分析可能较慢。',
    'upload.zone.title': '点击、拖拽或粘贴图片/视频到此处',
    'upload.zone.formats':
      '支持 JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A',
    'upload.button': '开始检测',
    'upload.status.init': '正在初始化…',
    'platforms.title': '可识别的平台 / 工具',
    'platforms.desc':
      '这里只代表<strong>当前可识别的来源痕迹范围</strong>，不代表支持所有 AI 图片/视频平台，更不代表能只看像素就断定真伪。',
    'signals.title': '支持的信号类型',
    'formats.title': '支持格式',
    'results.title': '检测结果',
    'results.subtitle': '结果会列出命中的信号、置信度、字段详情和限制说明。',
    'results.empty': '选一个原始文件试试。越原始的文件，越容易保留可检测的来源信号。',
    skeleton: '加载中…',
    'status.ready': '就绪，可以开始检测。',
    'status.error': '初始化失败，请刷新重试。',
    'status.no_file': '还没有选择文件。',
    'status.selected': '已选择：',
    'status.analyzing': '正在本地分析文件…',
    'status.done': '分析完成。',
    'status.unsupported': '请选择支持的图片、视频或音频文件。',
    'btn.idle': '开始检测',
    'btn.running': '检测中…',
    'upload.files.selected': '个文件已选择',
    'history.title': '最近检测',
    'history.subtitle': '点击可重新查看结果（仅保存在本地浏览器）',
    'history.empty': '暂无检测记录。',
    'share.button': '📋 复制报告',
    'share.copied': '✓ 已复制',
    'batch.files': '个文件',
    'batch.ai_detected': '个检测到 AI 信号',
    'report.ai_yes': '检测到 AI 来源信号',
    'report.ai_no': '未检测到已知 AI 来源信号',
    'report.no_signals': '没检测到已知 AI 来源信号。注意：这不等于文件一定不是 AI 生成。',
    'report.no_limitations': '没有额外限制说明。',
    'report.label.filename': '文件名',
    'report.label.mime': 'MIME 类型',
    'report.label.media_type': '媒体类型',
    'report.label.mode': '模式',
    'report.label.signals': '信号数量',
    'report.heading.signals': '命中的信号',
    'report.heading.limits': '限制与风险提示',
    'video.frame_failed': '视频帧分析未完成',
    'video.no_frames': '未能抽取可分析的视频帧',
    'sample.soon': '样本即将上线',
    'status.loading_engine': '正在加载检测引擎…',
    'nav.methodology': '方法论',
    // result page keys
    'result.state.a': '发现可验证的来源凭证',
    'result.state.b': '发现 AI 相关元数据',
    'result.state.c': '未发现可识别的来源信号',
    'result.state.d': '来源声明无法完成验证',
    'result.state.c.note':
      '这不能证明文件由人类创作。来源信息可能从未写入，也可能在截图、压缩、转码或重新导出时被删除。',
    'result.state.d.note':
      '文件包含来源信息，但签名失效或字段之间存在冲突，不能给出确定性来源结论。',
    'result.level': '证据等级',
    'result.level.a': '签名有效',
    'result.level.b': '弱信号（未签名元数据）',
    'result.level.c': '未发现可识别信号',
    'result.level.d': '验证失败 / 字段冲突',
    'result.found': '发现的信号',
    'result.notfound': '未发现的信号',
    'result.none': '无',
    'result.allfound': '所有层都发现了信号',
    'result.limits': '限制说明',
    'result.next': '下一步建议',
    'result.clues': '传播与编辑线索',
    'result.clues.none': '未发现明显的编辑或传播线索（这既不能证明也不能否定文件被处理过）。',
    'result.expert': '专家模式',
    'layer.c2pa': 'C2PA 数字签名',
    'layer.png': 'PNG 生成参数',
    'layer.mp4': '视频容器/SEI',
    'next.c.0': '确认是否为原始文件',
    'next.c.1': '尝试获取最早发布版本',
    'next.c.2': '检查是否为截图',
    'next.c.3': '检查是否经过聊天软件压缩',
    'next.c.4': '谨慎参考视觉异常，不要单独依赖',
    'next.c.5': '查看对应平台的已知标记',
    'next.c.6': '对比其他来源文件',
    'next.ab.0': '查看该字段的含义',
    'next.ab.1': '查看平台指纹档案',
    'next.ab.2': '比较其他平台的来源声明',
    'next.ab.3': '查看相同平台真实样本',
    'next.ab.4': '导出检测报告',
  },

  // ── Traditional Chinese ─────────────────────────────────────────
  'zh-TW': {
    'nav.tool': '檢測工具',
    'nav.platforms': '平台指南',
    'nav.tools': '工具',
    'nav.blog': '知識庫',
    'nav.about': '關於',
    'nav.privacy': '隱私政策',
    'nav.terms': '服務條款',
    'nav.contact': '聯繫',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · 圖片/影片僅在本地瀏覽器分析，不上傳伺服器`,
    'page.title': 'AICheck365 · AI 圖片/影片檢測辨識 | 免費判斷 AI 生成內容',
    'page.description':
      '在瀏覽器本機辨識圖片/影片裡的 AI 來源線索，快速判斷內容是否由 AI 生成。支援 EXIF、XMP、C2PA、PNG 文字區塊、MP4/MOV metadata 與影片幀浮水印線索，不上傳檔案。',
    eyebrow: 'AI 圖片/影片來源偵測',
    'metric.uploads.value': '0',
    'metric.uploads.label': '伺服器上傳',
    'metric.local.value': '100%',
    'metric.local.label': '本地執行',
    'trust.privacy': '隱私優先',
    'trust.privacy.desc': '檔案只在目前瀏覽器內讀取',
    'trust.original': '適合原圖偵測',
    'trust.original.desc': '保留元數據的原始檔案命中率更高',
    'trust.explain': '結果可解釋',
    'trust.explain.desc': '顯示命中來源、可信度與具體欄位',
    notice:
      '<strong>重要提示：</strong>這不是萬能 AI 鑑定器。它只基於 EXIF / XMP / C2PA / PNG 文字區塊 / MP4/MOV 元數據 / 檔案名稱等來源訊號做輔助判斷。影片幀分析會在本地瀏覽器執行，可能較慢。若檔案經社群平台壓縮、截圖、重新匯出或清除元數據，很多訊號會直接消失。',
    'upload.title': '上傳圖片/影片',
    'upload.subtitle': '選擇圖片或影片後點擊偵測。所有分析都在本機完成，影片幀分析可能較慢。',
    'upload.zone.title': '點擊、拖曳或貼上圖片/影片到此處',
    'upload.zone.formats':
      '支援 JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A',
    'upload.button': '開始偵測',
    'upload.status.init': '正在初始化…',
    'platforms.title': '可識別的平台 / 工具',
    'platforms.desc':
      '這裡只代表<strong>目前可識別的來源痕跡範圍</strong>，不代表支援所有 AI 圖片/影片平台，更不代表能只看像素就斷定真偽。',
    'signals.title': '支援的訊號類型',
    'formats.title': '支援格式',
    'results.title': '偵測結果',
    'results.subtitle': '結果會列出命中的訊號、可信度、欄位詳情和限制說明。',
    'results.empty': '選一個原始檔案試試。越原始的檔案，越容易保留可偵測的來源訊號。',
    skeleton: '載入中…',
    'status.ready': '就緒，可以開始偵測。',
    'status.error': '初始化失敗，請重新整理。',
    'status.no_file': '尚未選擇檔案。',
    'status.selected': '已選擇：',
    'status.analyzing': '正在本地分析檔案…',
    'status.done': '分析完成。',
    'status.unsupported': '請選擇支援的圖片、影片或音訊檔案。',
    'btn.idle': '開始偵測',
    'btn.running': '偵測中…',
    'upload.files.selected': '個檔案已選擇',
    'history.title': '最近偵測',
    'history.subtitle': '點擊可重新查看結果（僅保存在本地瀏覽器）',
    'history.empty': '暫無偵測記錄。',
    'share.button': '📋 複製報告',
    'share.copied': '✓ 已複製',
    'batch.files': '個檔案',
    'batch.ai_detected': '個偵測到 AI 訊號',
    'report.ai_yes': '偵測到 AI 來源訊號',
    'report.ai_no': '未偵測到已知 AI 來源訊號',
    'report.no_signals': '未偵測到已知 AI 來源訊號。注意：這不等於檔案一定不是 AI 生成。',
    'report.no_limitations': '沒有額外限制說明。',
    'report.label.filename': '檔案名稱',
    'report.label.mime': 'MIME 類型',
    'report.label.media_type': '媒體類型',
    'report.label.mode': '模式',
    'report.label.signals': '訊號數量',
    'report.heading.signals': '命中的訊號',
    'report.heading.limits': '限制與風險提示',
    'video.frame_failed': '影片幀分析未完成',
    'video.no_frames': '未能抽取可分析的影片幀',
    'sample.soon': '樣本即將上線',
    'status.loading_engine': '正在載入偵測引擎…',
    'nav.methodology': '方法論',
    'hero.h1': 'AI 圖片/影片辨識：不要問它像不像，看它留下了什麼',
    'hero.lead':
      '拖入原始圖片或影片，立即判斷是否為 AI 生成。AICheck365 會檢查 C2PA、EXIF、XMP、PNG 文字、生成參數和影片容器中的來源線索。',
    'hero.privacy': '檔案在你的瀏覽器中處理，不會離開你的裝置。',
    'hero.cta.primary': '拖入原始檔案',
    'hero.cta.secondary': '先拆一個真實樣本',
    // result page keys
    'result.state.a': '發現可驗證的來源憑證',
    'result.state.b': '發現 AI 相關元數據',
    'result.state.c': '未發現可識別的來源訊號',
    'result.state.d': '來源聲明無法完成驗證',
    'result.state.c.note':
      '這不能證明檔案由人類創作。來源資訊可能從未寫入，也可能在截圖、壓縮、轉碼或重新匯出時被刪除。',
    'result.state.d.note':
      '檔案包含來源資訊，但簽名失效或欄位之間存在衝突，無法給出確定性來源結論。',
    'result.level': '證據等級',
    'result.level.a': '簽名有效',
    'result.level.b': '弱訊號（未簽名元數據）',
    'result.level.c': '未發現可識別訊號',
    'result.level.d': '驗證失敗 / 欄位衝突',
    'result.found': '發現的訊號',
    'result.notfound': '未發現的訊號',
    'result.none': '無',
    'result.allfound': '所有層都發現了訊號',
    'result.limits': '限制說明',
    'result.next': '下一步建議',
    'result.clues': '傳播與編輯線索',
    'result.clues.none': '未發現明顯的編輯或傳播線索（這既不能證明也不能否定檔案被處理過）。',
    'result.expert': '專家模式',
    'layer.c2pa': 'C2PA 數位簽名',
    'layer.png': 'PNG 生成參數',
    'layer.mp4': '影片容器/SEI',
    'next.c.0': '確認是否為原始檔案',
    'next.c.1': '嘗試取得最早發布版本',
    'next.c.2': '檢查是否為截圖',
    'next.c.3': '檢查是否經過通訊軟體壓縮',
    'next.c.4': '謹慎參考視覺異常，不要單獨依賴',
    'next.c.5': '查看對應平台的已知標記',
    'next.c.6': '對比其他來源檔案',
    'next.ab.0': '查看該欄位的含義',
    'next.ab.1': '查看平台指紋檔案',
    'next.ab.2': '比較其他平台的來源聲明',
    'next.ab.3': '查看相同平台真實樣本',
    'next.ab.4': '匯出偵測報告',
  },

  // ── English ─────────────────────────────────────────────────────
  en: {
    'nav.tool': 'Detector',
    'nav.platforms': 'Platform Guides',
    'nav.tools': 'Tools',
    'nav.blog': 'Blog',
    'nav.about': 'About',
    'nav.privacy': 'Privacy Policy',
    'nav.terms': 'Terms',
    'nav.contact': 'Contact',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · Images and videos are analyzed locally in your browser, never uploaded`,
    'page.title': 'Free AI Image & Video Detector — Runs in Your Browser | AICheck365',
    'page.description':
      'Free AI image and video detector that runs in your browser. It reads C2PA Content Credentials, EXIF/XMP, PNG text chunks and MP4/MOV metadata — no uploads, no signup.',
    eyebrow: 'AI Image/Video Origin Detection',
    'hero.h1': 'AI Image & Video Detector: see what the file left behind',
    'hero.lead':
      'Drop in an original image or video. AICheck365 inspects the C2PA, EXIF, XMP, PNG text, generation parameters, and video-container origin clues.',
    'hero.privacy': 'Files are processed in your browser and never leave your device.',
    'hero.cta.primary': 'Drop an original file',
    'hero.cta.secondary': 'Inspect a real sample first',
    'metric.uploads.value': '0',
    'metric.uploads.label': 'Server Uploads',
    'metric.local.value': '100%',
    'metric.local.label': 'Local Processing',
    'trust.privacy': 'Privacy First',
    'trust.privacy.desc': 'Files are only read inside your browser',
    'trust.original': 'Best with Originals',
    'trust.original.desc': 'Original files retain more detectable signals',
    'trust.explain': 'Explainable Results',
    'trust.explain.desc': 'Lists matched fields and confidence',
    notice:
      '<strong>Important:</strong> This is not a magic AI detector. It only uses EXIF / XMP / C2PA / PNG text chunks / MP4/MOV metadata / filename signals as supplementary indicators. Video-frame analysis runs locally in the browser and may be slow. If a file was compressed by social platforms, screenshotted, re-exported, or had metadata stripped, most signals will disappear.',
    'upload.title': 'Upload Image/Video',
    'upload.subtitle':
      'Select an image or video and click Analyze. All processing happens locally; video-frame analysis may be slower.',
    'upload.zone.title': 'Click, drag, or paste an image/video here',
    'upload.zone.formats':
      'JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A supported',
    'upload.button': 'Analyze',
    'upload.status.init': 'Initializing…',
    'platforms.title': 'Detectable Platforms / Tools',
    'platforms.desc':
      'This only represents <strong>currently detectable trace patterns</strong>. It does not cover all AI platforms and cannot determine authenticity from pixels alone.',
    'signals.title': 'Supported Signal Types',
    'formats.title': 'Supported Formats',
    'results.title': 'Detection Results',
    'results.subtitle':
      'Results list matched signals, confidence levels, field details, and limitations.',
    'results.empty':
      'Try an original file. The less processed it is, the more detectable signals it retains.',
    skeleton: 'Loading…',
    'status.ready': 'Ready to analyze.',
    'status.error': 'Initialization failed. Please refresh.',
    'status.no_file': 'No file selected.',
    'status.selected': 'Selected: ',
    'status.analyzing': 'Analyzing file locally…',
    'status.done': 'Analysis complete.',
    'status.unsupported': 'Please select a supported image, video, or audio file.',
    'btn.idle': 'Analyze',
    'btn.running': 'Analyzing…',
    'upload.files.selected': 'files selected',
    'history.title': 'Recent Detections',
    'history.subtitle': 'Click to review past results (stored locally only)',
    'history.empty': 'No recent detections yet.',
    'share.button': '📋 Copy Report',
    'share.copied': '✓ Copied!',
    'batch.files': 'files',
    'batch.ai_detected': 'with AI signals',
    'report.ai_yes': 'AI Origin Signals Detected',
    'report.ai_no': 'No Known AI Origin Signals Found',
    'report.no_signals':
      'No known AI origin signals detected. Note: this does not mean the file is not AI-generated.',
    'report.no_limitations': 'No additional limitations.',
    'report.label.filename': 'Filename',
    'report.label.mime': 'MIME Type',
    'report.label.media_type': 'Media Type',
    'report.label.mode': 'Mode',
    'report.label.signals': 'Signal Count',
    'report.heading.signals': 'Matched Signals',
    'report.heading.limits': 'Limitations & Risk Notes',
    'video.frame_failed': 'Video frame analysis was not completed',
    'video.no_frames': 'No decodable video frames were extracted',
    'sample.soon': 'Samples coming soon',
    'status.loading_engine': 'Loading detection engine…',
    'nav.methodology': 'Methodology',
    // result page keys
    'result.state.a': 'Verifiable origin credentials found',
    'result.state.b': 'AI-related metadata found',
    'result.state.c': 'No identifiable origin signals found',
    'result.state.d': 'Origin claim could not be verified',
    'result.state.c.note':
      'This does not prove the file was made by a human. Provenance data may never have been written, or may have been stripped during screenshot, compression, transcoding, or re-export.',
    'result.state.d.note':
      'The file contains provenance data, but the signature is invalid or fields conflict — a definitive origin conclusion cannot be drawn.',
    'result.level': 'Evidence Level',
    'result.level.a': 'Valid digital signature',
    'result.level.b': 'Weak signal (unsigned metadata)',
    'result.level.c': 'No identifiable signal found',
    'result.level.d': 'Verification failed / field conflict',
    'result.found': 'Found signals',
    'result.notfound': 'Not-found signals',
    'result.none': 'None',
    'result.allfound': 'Signals found in all layers',
    'result.limits': 'Limitations',
    'result.next': 'Next steps',
    'result.clues': 'Propagation & editing clues',
    'result.clues.none':
      'No obvious editing or propagation clues found (this neither proves nor disproves that the file was processed).',
    'result.expert': 'Expert mode',
    'layer.c2pa': 'C2PA digital signature',
    'layer.png': 'PNG generation parameters',
    'layer.mp4': 'Video container / SEI',
    'next.c.0': 'Confirm whether this is an original file',
    'next.c.1': 'Try to find the earliest published version',
    'next.c.2': 'Check whether it is a screenshot',
    'next.c.3': 'Check for messaging-app compression',
    'next.c.4': 'Use visual artifacts with caution — do not rely on them alone',
    'next.c.5': 'Review known signals for the relevant platform',
    'next.c.6': 'Compare against other sourced copies',
    'next.ab.0': 'Look up what this field means',
    'next.ab.1': 'Check the platform fingerprint archive',
    'next.ab.2': 'Compare provenance claims across platforms',
    'next.ab.3': 'Review authentic samples from the same platform',
    'next.ab.4': 'Export the detection report',
  },

  // ── Japanese ─────────────────────────────────────────────────────
  ja: {
    'nav.tool': '検出ツール',
    'nav.platforms': 'プラットフォーム',
    'nav.tools': 'ツール',
    'nav.blog': 'ブログ',
    'nav.about': 'について',
    'nav.privacy': 'プライバシー',
    'nav.terms': '利用規約',
    'nav.contact': 'お問い合わせ',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · 画像と動画はブラウザ内でローカル分析されます`,
    'page.title': 'AICheck365 · AI画像/動画 判定・検出ツール | 無料でAI生成メディアを判別',
    'page.description':
      'AI画像・動画の無料判定・検出ツール。EXIF、XMP、C2PA、PNG テキスト、MP4/MOV メタデータ、動画フレームの透かしなど、ファイルに残る手がかりをブラウザ内で読み取り、AI 生成かどうかの判別を支援します。ファイルはアップロードされません。',
    eyebrow: 'AI画像/動画の出所検出',
    'metric.uploads.value': '0',
    'metric.uploads.label': 'サーバーアップロード',
    'metric.local.value': '100%',
    'metric.local.label': 'ローカル処理',
    'trust.privacy': 'プライバシー優先',
    'trust.privacy.desc': 'ファイルはブラウザ内でのみ読み込まれます',
    'trust.original': 'オリジナルファイルに最適',
    'trust.original.desc': '加工や転送を経ていない元ファイルほどシグナルが残っています',
    'trust.explain': '説明可能な結果',
    'trust.explain.desc': '一致したシグナル・信頼度・フィールドの詳細を表示します',
    notice:
      '<strong>ご注意：</strong>これは「何でも見抜ける」万能の AI 判定ツールではありません。ファイルに現在も残っている EXIF / XMP / C2PA / PNG テキストチャンク / MP4・MOV メタデータ / ファイル名などの手がかりを読み取り、判断を補助します。SNS での再圧縮やスクリーンショット、再書き出しを経たファイルでは、多くのシグナルがすでに失われています。動画のフレーム分析はブラウザ内で実行されるため、時間がかかる場合があります。',
    'upload.title': '画像/動画をアップロード',
    'upload.subtitle':
      '画像または動画を選択して「検出」をクリックしてください。すべての処理はローカルで行われます。',
    'upload.zone.title': '画像/動画をクリック、ドラッグ、または貼り付け',
    'upload.zone.formats':
      'JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A 対応',
    'upload.button': '検出開始',
    'upload.status.init': '初期化中…',
    'platforms.title': '検出可能なプラットフォーム / ツール',
    'platforms.desc':
      'これは<strong>現在検出可能な痕跡パターンの範囲</strong>を示すものです。すべてのAIプラットフォームに対応しているわけではなく、ピクセルのみで真偽を判断することもできません。',
    'signals.title': '対応シグナルタイプ',
    'formats.title': '対応フォーマット',
    'results.title': '検出結果',
    'results.subtitle': '一致したシグナル・信頼度・フィールド詳細・制限事項が表示されます。',
    'results.empty':
      'オリジナル画像を試してください。処理が少ないほど、検出可能なシグナルが多く残ります。',
    skeleton: '読み込み中…',
    'status.ready': '準備完了。検出を開始できます。',
    'status.error': '初期化に失敗しました。ページを更新してください。',
    'status.no_file': 'ファイルが選択されていません。',
    'status.selected': '選択済み：',
    'status.analyzing': 'ローカルでファイルを分析中…',
    'status.done': '分析完了。',
    'status.unsupported': '対応する画像・動画・音声ファイルを選択してください。',
    'btn.idle': '検出開始',
    'btn.running': '検出中…',
    'report.ai_yes': 'AI出所シグナルを検出',
    'report.ai_no': '既知のAI出所シグナルは検出されませんでした',
    'report.no_signals':
      '既知のAI出所シグナルは検出されませんでした。注意：これはファイルがAI生成でないことを意味しません。',
    'report.no_limitations': '追加の制限事項はありません。',
    'report.label.filename': 'ファイル名',
    'report.label.mime': 'MIMEタイプ',
    'report.label.media_type': 'メディアタイプ',
    'report.label.mode': 'モード',
    'report.label.signals': 'シグナル数',
    'report.heading.signals': '一致したシグナル',
    'report.heading.limits': '制限とリスク',
    'upload.files.selected': 'ファイルを選択中',
    'history.title': '最近の検出',
    'history.subtitle': 'クリックして過去の結果を確認（ローカル保存のみ）',
    'history.empty': '最近の検出はありません。',
    'share.button': '📋 レポートをコピー',
    'share.copied': '✓ コピー済み',
    'batch.files': 'ファイル',
    'batch.ai_detected': '件のAIシグナルを検出',
    'video.frame_failed': '動画フレーム分析が完了しませんでした',
    'video.no_frames': '解析可能な動画フレームを抽出できませんでした',
    'sample.soon': 'サンプル近日公開',
    'status.loading_engine': '検出エンジンを読み込み中…',
    'nav.methodology': '方法論',
    'hero.h1': 'AI画像・動画の判定ツール：残された痕跡を見る',
    'hero.lead':
      'オリジナルの画像や動画をドロップするだけ。AICheck365 が C2PA、EXIF、XMP、PNG テキスト、生成パラメータ、動画コンテナを調べ、AI 生成の痕跡が残っていないかを確認します。',
    'hero.privacy': 'ファイルはブラウザ内で処理され、端末の外に送信されることはありません。',
    'hero.cta.primary': 'オリジナルファイルをドロップ',
    'hero.cta.secondary': 'まずサンプルで試してみる',
    // result page keys
    'result.state.a': '検証可能な出所資格情報が見つかりました',
    'result.state.b': 'AI関連メタデータが見つかりました',
    'result.state.c': '識別可能な出所シグナルは見つかりませんでした',
    'result.state.d': '出所の主張を完全に検証できませんでした',
    'result.state.c.note':
      'これはファイルが人間によって作成されたことを証明しません。出所情報が書き込まれていない場合や、スクリーンショット・圧縮・トランスコード・再エクスポート時に削除された可能性があります。',
    'result.state.d.note':
      'ファイルには出所情報が含まれますが、署名が無効またはフィールド間に矛盾があり、確定的な出所結論を出すことができません。',
    'result.level': '証拠レベル',
    'result.level.a': '有効なデジタル署名',
    'result.level.b': '弱いシグナル（未署名メタデータ）',
    'result.level.c': '識別可能なシグナルなし',
    'result.level.d': '検証失敗 / フィールド競合',
    'result.found': '発見されたシグナル',
    'result.notfound': '未検出のシグナル',
    'result.none': 'なし',
    'result.allfound': 'すべての層でシグナルが見つかりました',
    'result.limits': '制限事項',
    'result.next': '次のステップ',
    'result.clues': '伝播・編集の手がかり',
    'result.clues.none':
      '明らかな編集や伝播の手がかりは見つかりませんでした（これはファイルが処理されたかどうかを証明も否定もしません）。',
    'result.expert': 'エキスパートモード',
    'layer.c2pa': 'C2PA デジタル署名',
    'layer.png': 'PNG 生成パラメータ',
    'layer.mp4': '動画コンテナ / SEI',
    'next.c.0': '元のファイルかどうか確認する',
    'next.c.1': '最初の公開バージョンを入手してみる',
    'next.c.2': 'スクリーンショットかどうか確認する',
    'next.c.3': 'メッセージアプリによる圧縮がないか確認する',
    'next.c.4': '視覚的な異常は慎重に参照し、単独では依拠しない',
    'next.c.5': '対象プラットフォームの既知マーカーを確認する',
    'next.c.6': '他の出所のコピーと比較する',
    'next.ab.0': 'このフィールドの意味を調べる',
    'next.ab.1': 'プラットフォーム指紋アーカイブを確認する',
    'next.ab.2': 'プラットフォーム間の出所の主張を比較する',
    'next.ab.3': '同じプラットフォームの本物サンプルを確認する',
    'next.ab.4': '検出レポートをエクスポートする',
  },

  // ── Korean ───────────────────────────────────────────────────────
  ko: {
    'nav.tool': '감지 도구',
    'nav.platforms': '플랫폼 가이드',
    'nav.tools': '도구',
    'nav.blog': '블로그',
    'nav.about': '소개',
    'nav.privacy': '개인정보처리방침',
    'nav.terms': '이용약관',
    'nav.contact': '문의',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · 이미지와 비디오는 브라우저에서 로컬로 분석됩니다`,
    'page.title': 'AICheck365 · AI 이미지/비디오 판독기 | 무료 AI 생성 이미지 판별',
    'page.description':
      'AI 생성 이미지 판별 도구. 브라우저에서 이미지/비디오 파일의 AI 출처 단서를 로컬로 판독합니다. EXIF, XMP, C2PA, PNG 텍스트, MP4/MOV 메타데이터, 비디오 프레임 워터마크를 읽습니다.',
    eyebrow: 'AI 이미지/동영상 출처 감지',
    'metric.uploads.value': '0',
    'metric.uploads.label': '서버 업로드',
    'metric.local.value': '100%',
    'metric.local.label': '로컬 처리',
    'trust.privacy': '프라이버시 우선',
    'trust.privacy.desc': '파일은 브라우저 내에서만 읽힙니다',
    'trust.original': '원본 이미지에 최적',
    'trust.original.desc': '메타데이터가 보존된 원본 파일의 감지율이 높습니다',
    'trust.explain': '설명 가능한 결과',
    'trust.explain.desc': '신호 출처, 신뢰도, 필드 상세 정보 표시',
    notice:
      '<strong>중요:</strong> 이것은 만능 AI 판별기가 아닙니다. EXIF / XMP / C2PA / PNG 텍스트 청크 / 파일명 신호를 보조 지표로만 사용합니다. SNS 압축, 스크린샷, 재내보내기, 메타데이터 제거를 거친 이미지는 대부분의 신호가 사라집니다.',
    'upload.title': '이미지/동영상 업로드',
    'upload.subtitle':
      '이미지 또는 동영상을 선택하고 분석을 클릭하세요. 모든 처리는 로컬에서 이루어집니다.',
    'upload.zone.title': '이미지/동영상을 클릭, 드래그 또는 붙여넣기',
    'upload.zone.formats':
      'JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A 지원',
    'upload.button': '분석 시작',
    'upload.status.init': '초기화 중…',
    'platforms.title': '감지 가능한 플랫폼 / 도구',
    'platforms.desc':
      '이것은 <strong>현재 감지 가능한 흔적 패턴의 범위</strong>를 나타냅니다. 모든 AI 플랫폼을 지원하지 않으며, 픽셀만으로 진위를 판단할 수 없습니다.',
    'signals.title': '지원 신호 유형',
    'formats.title': '지원 형식',
    'results.title': '감지 결과',
    'results.subtitle': '일치하는 신호, 신뢰도, 필드 세부 정보, 제한 사항이 표시됩니다.',
    'results.empty': '원본 이미지를 시도해보세요. 처리가 적을수록 더 많은 신호가 남아 있습니다.',
    skeleton: '로딩 중…',
    'status.ready': '준비 완료. 분석을 시작할 수 있습니다.',
    'status.error': '초기화에 실패했습니다. 페이지를 새로 고침하세요.',
    'status.no_file': '파일이 선택되지 않았습니다.',
    'status.selected': '선택됨: ',
    'status.analyzing': '로컬에서 파일 분석 중…',
    'status.done': '분석 완료.',
    'status.unsupported': '지원되는 이미지, 동영상 또는 오디오 파일을 선택하세요.',
    'btn.idle': '분석 시작',
    'btn.running': '분석 중…',
    'report.ai_yes': 'AI 출처 신호 감지됨',
    'report.ai_no': '알려진 AI 출처 신호 없음',
    'report.no_signals':
      '알려진 AI 출처 신호가 감지되지 않았습니다. 참고: 이것이 파일이 AI 생성이 아님을 의미하지는 않습니다.',
    'report.no_limitations': '추가 제한 사항 없음.',
    'report.label.filename': '파일명',
    'report.label.mime': 'MIME 타입',
    'report.label.media_type': '미디어 타입',
    'report.label.mode': '모드',
    'report.label.signals': '신호 수',
    'report.heading.signals': '일치한 신호',
    'report.heading.limits': '제한 사항 및 위험 안내',
    'upload.files.selected': '개 파일 선택됨',
    'history.title': '최근 감지',
    'history.subtitle': '클릭하면 이전 결과를 다시 볼 수 있습니다（로컬 저장만）',
    'history.empty': '최근 감지 기록이 없습니다.',
    'share.button': '📋 보고서 복사',
    'share.copied': '✓ 복사됨',
    'batch.files': '개 파일',
    'batch.ai_detected': '개 AI 신호 감지',
    'video.frame_failed': '동영상 프레임 분석이 완료되지 않았습니다',
    'video.no_frames': '분석 가능한 동영상 프레임을 추출하지 못했습니다',
    'sample.soon': '샘플 곧 출시 예정',
    'status.loading_engine': '감지 엔진 로딩 중…',
    'nav.methodology': '방법론',
    'hero.h1': 'AI 이미지·영상 판독기: 파일에 남은 흔적을 확인',
    'hero.lead':
      '원본 이미지나 동영상을 드롭해 AI 생성 여부를 판별하세요. AICheck365는 C2PA, EXIF, XMP, PNG 텍스트, 생성 파라미터, 동영상 컨테이너의 출처 단서를 검사합니다.',
    'hero.privacy': '파일은 브라우저에서 처리되며 기기를 떠나지 않습니다.',
    'hero.cta.primary': '원본 파일 드롭',
    'hero.cta.secondary': '먼저 실제 샘플 확인',
    // result page keys
    'result.state.a': '검증 가능한 출처 자격증명 발견',
    'result.state.b': 'AI 관련 메타데이터 발견',
    'result.state.c': '식별 가능한 출처 신호 없음',
    'result.state.d': '출처 주장을 완전히 검증할 수 없음',
    'result.state.c.note':
      '이것은 파일이 인간에 의해 만들어졌음을 증명하지 않습니다. 출처 정보가 처음부터 기록되지 않았거나 스크린샷, 압축, 트랜스코딩, 재내보내기 과정에서 삭제되었을 수 있습니다.',
    'result.state.d.note':
      '파일에 출처 정보가 포함되어 있지만 서명이 유효하지 않거나 필드 간 충돌이 있어 확정적인 출처 결론을 내릴 수 없습니다.',
    'result.level': '증거 수준',
    'result.level.a': '유효한 디지털 서명',
    'result.level.b': '약한 신호（서명 없는 메타데이터）',
    'result.level.c': '식별 가능한 신호 없음',
    'result.level.d': '검증 실패 / 필드 충돌',
    'result.found': '발견된 신호',
    'result.notfound': '미발견 신호',
    'result.none': '없음',
    'result.allfound': '모든 레이어에서 신호 발견',
    'result.limits': '제한 사항',
    'result.next': '다음 단계',
    'result.clues': '전파 및 편집 단서',
    'result.clues.none':
      '명확한 편집이나 전파 단서가 발견되지 않았습니다（이것은 파일이 처리되었는지 여부를 증명하거나 부정하지 않습니다）.',
    'result.expert': '전문가 모드',
    'layer.c2pa': 'C2PA 디지털 서명',
    'layer.png': 'PNG 생성 파라미터',
    'layer.mp4': '동영상 컨테이너 / SEI',
    'next.c.0': '원본 파일인지 확인하기',
    'next.c.1': '가장 초기에 게시된 버전 찾기',
    'next.c.2': '스크린샷인지 확인하기',
    'next.c.3': '메신저 앱 압축 여부 확인하기',
    'next.c.4': '시각적 이상 징후를 신중하게 참고하되 단독으로 의존하지 않기',
    'next.c.5': '해당 플랫폼의 알려진 마커 확인하기',
    'next.c.6': '다른 출처 복사본과 비교하기',
    'next.ab.0': '이 필드의 의미 조회하기',
    'next.ab.1': '플랫폼 지문 아카이브 확인하기',
    'next.ab.2': '플랫폼 간 출처 주장 비교하기',
    'next.ab.3': '같은 플랫폼의 실제 샘플 확인하기',
    'next.ab.4': '감지 보고서 내보내기',
  },

  // ── German ───────────────────────────────────────────────────────
  de: {
    'nav.tool': 'Detektor',
    'nav.platforms': 'Plattform-Guides',
    'nav.tools': 'Werkzeuge',
    'nav.blog': 'Blog',
    'nav.about': 'Über uns',
    'nav.privacy': 'Datenschutz',
    'nav.terms': 'Nutzungsbedingungen',
    'nav.contact': 'Kontakt',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · Bilder und Videos werden lokal im Browser analysiert`,
    'page.title': 'KI-Bilder & Videos kostenlos prüfen — im Browser | AICheck365',
    'page.description':
      'Kostenlose KI-Bild- und Videoerkennung direkt im Browser: liest C2PA Content Credentials, EXIF/XMP, PNG-Text und MP4/MOV-Metadaten — ohne Upload, ohne Anmeldung.',
    eyebrow: 'KI-Bild-/Videoherkunft erkennen',
    'metric.uploads.value': '0',
    'metric.uploads.label': 'Server-Uploads',
    'metric.local.value': '100%',
    'metric.local.label': 'Lokale Verarbeitung',
    'trust.privacy': 'Datenschutz zuerst',
    'trust.privacy.desc': 'Dateien werden nur im Browser gelesen',
    'trust.original': 'Am besten mit Originalen',
    'trust.original.desc': 'Unbearbeitete Dateien behalten mehr erkennbare Signale',
    'trust.explain': 'Nachvollziehbare Ergebnisse',
    'trust.explain.desc': 'Zeigt Signalquelle, Konfidenz und Felddetails',
    notice:
      '<strong>Wichtig:</strong> Dies ist kein universeller KI-Detektor. Es werden nur EXIF / XMP / PNG-Textblöcke / Dateinamen-Signale als ergänzende Indikatoren verwendet. Wenn das Bild von sozialen Plattformen komprimiert, per Screenshot erstellt, re-exportiert oder Metadaten entfernt wurden, verschwinden die meisten Signale.',
    'upload.title': 'Bild/Video hochladen',
    'upload.subtitle':
      'Wählen Sie ein Bild oder Video und klicken Sie auf „Analysieren". Die Verarbeitung erfolgt lokal.',
    'upload.zone.title': 'Bild/Video anklicken, hierher ziehen oder einfügen',
    'upload.zone.formats':
      'JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A unterstützt',
    'upload.button': 'Analysieren',
    'upload.status.init': 'Initialisierung…',
    'platforms.title': 'Erkennbare Plattformen / Tools',
    'platforms.desc':
      'Dies zeigt nur den <strong>aktuell erkennbaren Spurbereich</strong>. Nicht alle KI-Plattformen werden abgedeckt, und Authentizität kann nicht anhand von Pixeln allein bestimmt werden.',
    'signals.title': 'Unterstützte Signaltypen',
    'formats.title': 'Unterstützte Formate',
    'results.title': 'Erkennungsergebnisse',
    'results.subtitle':
      'Ergebnisse zeigen übereinstimmende Signale, Konfidenz, Felddetails und Einschränkungen.',
    'results.empty':
      'Probieren Sie ein Originalbild. Je weniger verarbeitet, desto mehr erkennbare Signale bleiben erhalten.',
    skeleton: 'Lädt…',
    'status.ready': 'Bereit zur Analyse.',
    'status.error': 'Initialisierung fehlgeschlagen. Bitte aktualisieren.',
    'status.no_file': 'Keine Datei ausgewählt.',
    'status.selected': 'Ausgewählt: ',
    'status.analyzing': 'Datei wird lokal analysiert…',
    'status.done': 'Analyse abgeschlossen.',
    'status.unsupported': 'Bitte wählen Sie eine unterstützte Bild-, Video- oder Audiodatei.',
    'btn.idle': 'Analysieren',
    'btn.running': 'Analysiert…',
    'report.ai_yes': 'KI-Herkunftssignale erkannt',
    'report.ai_no': 'Keine bekannten KI-Herkunftssignale gefunden',
    'report.no_signals':
      'Keine bekannten KI-Herkunftssignale erkannt. Hinweis: Das bedeutet nicht, dass die Datei nicht KI-generiert ist.',
    'report.no_limitations': 'Keine weiteren Einschränkungen.',
    'report.label.filename': 'Dateiname',
    'report.label.mime': 'MIME-Typ',
    'report.label.media_type': 'Medientyp',
    'report.label.mode': 'Modus',
    'report.label.signals': 'Signalanzahl',
    'report.heading.signals': 'Übereinstimmende Signale',
    'report.heading.limits': 'Einschränkungen & Risikohinweise',
    'upload.files.selected': 'Dateien ausgewählt',
    'history.title': 'Letzte Erkennungen',
    'history.subtitle': 'Klicken, um frühere Ergebnisse anzuzeigen (nur lokal gespeichert)',
    'history.empty': 'Noch keine Erkennungen vorhanden.',
    'share.button': '📋 Bericht kopieren',
    'share.copied': '✓ Kopiert',
    'batch.files': 'Dateien',
    'batch.ai_detected': 'mit KI-Signalen',
    'video.frame_failed': 'Video-Frame-Analyse wurde nicht abgeschlossen',
    'video.no_frames': 'Keine analysierbaren Video-Frames extrahiert',
    'sample.soon': 'Beispiele demnächst verfügbar',
    'status.loading_engine': 'Erkennungsmodul wird geladen…',
    'nav.methodology': 'Methodik',
    'hero.h1': 'KI-Bild- und Video-Detektor: sieh, was die Datei hinterlassen hat',
    'hero.lead':
      'Legen Sie ein Originalbild oder -video ab. AICheck365 prüft C2PA, EXIF, XMP, PNG-Text, Generierungsparameter und Video-Container auf Herkunftshinweise.',
    'hero.privacy': 'Dateien werden in Ihrem Browser verarbeitet und verlassen Ihr Gerät nicht.',
    'hero.cta.primary': 'Originaldatei ablegen',
    'hero.cta.secondary': 'Zuerst echtes Beispiel ansehen',
    // result page keys
    'result.state.a': 'Verifizierbare Herkunftsnachweise gefunden',
    'result.state.b': 'KI-bezogene Metadaten gefunden',
    'result.state.c': 'Keine identifizierbaren Herkunftssignale gefunden',
    'result.state.d': 'Herkunftsangabe konnte nicht vollständig verifiziert werden',
    'result.state.c.note':
      'Dies beweist nicht, dass die Datei von einem Menschen erstellt wurde. Provenienzinformationen wurden möglicherweise nie geschrieben oder beim Screenshot, bei der Kompression, beim Transcoding oder Re-Export entfernt.',
    'result.state.d.note':
      'Die Datei enthält Provenienzinformationen, aber die Signatur ist ungültig oder Felder widersprechen sich — eine eindeutige Herkunftsaussage kann nicht gemacht werden.',
    'result.level': 'Beweisniveau',
    'result.level.a': 'Gültige digitale Signatur',
    'result.level.b': 'Schwaches Signal (unsignierte Metadaten)',
    'result.level.c': 'Kein identifizierbares Signal gefunden',
    'result.level.d': 'Verifizierung fehlgeschlagen / Feldkonflikt',
    'result.found': 'Gefundene Signale',
    'result.notfound': 'Nicht gefundene Signale',
    'result.none': 'Keine',
    'result.allfound': 'Signale in allen Ebenen gefunden',
    'result.limits': 'Einschränkungen',
    'result.next': 'Nächste Schritte',
    'result.clues': 'Verbreitungs- & Bearbeitungshinweise',
    'result.clues.none':
      'Keine offensichtlichen Bearbeitungs- oder Verbreitungshinweise gefunden (dies beweist weder noch widerlegt, dass die Datei verarbeitet wurde).',
    'result.expert': 'Expertenmodus',
    'layer.c2pa': 'C2PA digitale Signatur',
    'layer.png': 'PNG-Generierungsparameter',
    'layer.mp4': 'Video-Container / SEI',
    'next.c.0': 'Prüfen, ob es sich um eine Originaldatei handelt',
    'next.c.1': 'Früheste veröffentlichte Version suchen',
    'next.c.2': 'Prüfen, ob es ein Screenshot ist',
    'next.c.3': 'Messenger-App-Kompression prüfen',
    'next.c.4': 'Visuelle Artefakte vorsichtig interpretieren — nicht allein verlassen',
    'next.c.5': 'Bekannte Markierungen der entsprechenden Plattform prüfen',
    'next.c.6': 'Mit anderen Quelldateien vergleichen',
    'next.ab.0': 'Bedeutung dieses Feldes nachschlagen',
    'next.ab.1': 'Plattform-Fingerabdruck-Archiv prüfen',
    'next.ab.2': 'Herkunftsangaben über Plattformen vergleichen',
    'next.ab.3': 'Echte Beispiele derselben Plattform prüfen',
    'next.ab.4': 'Erkennungsbericht exportieren',
  },

  // ── French ───────────────────────────────────────────────────────
  fr: {
    'nav.tool': 'Détecteur',
    'nav.platforms': 'Guides Plateformes',
    'nav.tools': 'Outils',
    'nav.blog': 'Blog',
    'nav.about': 'À propos',
    'nav.privacy': 'Confidentialité',
    'nav.terms': 'Conditions',
    'nav.contact': 'Contact',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · Les images et vidéos sont analysées localement dans votre navigateur`,
    'page.title': "Détecteur d'images et vidéos IA gratuit — navigateur | AICheck365",
    'page.description':
      "Détecteur d'images et vidéos IA gratuit qui tourne dans votre navigateur : lit le C2PA, les métadonnées EXIF/XMP, les textes PNG et MP4/MOV. Sans envoi de fichier.",
    eyebrow: "Détection d'origine IA image/vidéo",
    'metric.uploads.value': '0',
    'metric.uploads.label': 'Uploads serveur',
    'metric.local.value': '100%',
    'metric.local.label': 'Traitement local',
    'trust.privacy': 'Confidentialité prioritaire',
    'trust.privacy.desc': 'Les fichiers sont lus uniquement dans votre navigateur',
    'trust.original': 'Meilleur avec les originaux',
    'trust.original.desc': 'Les fichiers non modifiés conservent plus de signaux détectables',
    'trust.explain': 'Résultats explicables',
    'trust.explain.desc': 'Affiche la source du signal, la confiance et les détails des champs',
    notice:
      "<strong>Important :</strong> Ce n'est pas un détecteur IA universel. Il utilise uniquement les signaux EXIF / XMP / blocs de texte PNG / nom de fichier comme indicateurs supplémentaires. Si l'image a été compressée par des plateformes sociales, capturée en screenshot, ré-exportée ou que ses métadonnées ont été supprimées, la plupart des signaux disparaissent.",
    'upload.title': 'Télécharger une image/vidéo',
    'upload.subtitle':
      "Sélectionnez une image ou une vidéo et cliquez sur Analyser. Tout le traitement s'effectue localement.",
    'upload.zone.title': 'Cliquez, glissez ou collez une image/vidéo ici',
    'upload.zone.formats':
      'JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A supportés',
    'upload.button': 'Analyser',
    'upload.status.init': 'Initialisation…',
    'platforms.title': 'Plateformes / Outils détectables',
    'platforms.desc':
      "Cela représente uniquement la <strong>plage de traces actuellement détectables</strong>. Toutes les plateformes IA ne sont pas couvertes et l'authenticité ne peut pas être déterminée par les pixels seuls.",
    'signals.title': 'Types de signaux supportés',
    'formats.title': 'Formats supportés',
    'results.title': 'Résultats de détection',
    'results.subtitle':
      'Les résultats listent les signaux correspondants, les niveaux de confiance, les détails des champs et les limitations.',
    'results.empty':
      'Essayez une image originale. Moins elle est traitée, plus elle conserve de signaux détectables.',
    skeleton: 'Chargement…',
    'status.ready': 'Prêt à analyser.',
    'status.error': "Échec de l'initialisation. Veuillez actualiser.",
    'status.no_file': 'Aucun fichier sélectionné.',
    'status.selected': 'Sélectionné : ',
    'status.analyzing': 'Analyse du fichier en local…',
    'status.done': 'Analyse terminée.',
    'status.unsupported': 'Veuillez sélectionner une image, vidéo ou piste audio prise en charge.',
    'btn.idle': 'Analyser',
    'btn.running': 'Analyse…',
    'report.ai_yes': "Signaux d'origine IA détectés",
    'report.ai_no': "Aucun signal d'origine IA connu détecté",
    'report.no_signals':
      "Aucun signal d'origine IA connu détecté. Remarque : cela ne signifie pas que le fichier n'est pas généré par IA.",
    'report.no_limitations': 'Aucune limitation supplémentaire.',
    'report.label.filename': 'Nom de fichier',
    'report.label.mime': 'Type MIME',
    'report.label.media_type': 'Type de média',
    'report.label.mode': 'Mode',
    'report.label.signals': 'Nombre de signaux',
    'report.heading.signals': 'Signaux correspondants',
    'report.heading.limits': 'Limitations et notes de risque',
    'upload.files.selected': 'fichiers sélectionnés',
    'history.title': 'Détections récentes',
    'history.subtitle': 'Cliquez pour revoir les résultats passés (stockés localement uniquement)',
    'history.empty': "Aucune détection récente pour l'instant.",
    'share.button': '📋 Copier le rapport',
    'share.copied': '✓ Copié !',
    'batch.files': 'fichiers',
    'batch.ai_detected': 'avec signaux IA',
    'video.frame_failed': "L'analyse des trames vidéo n'a pas été complétée",
    'video.no_frames': 'Aucune trame vidéo décodable extraite',
    'sample.soon': 'Exemples bientôt disponibles',
    'status.loading_engine': 'Chargement du moteur de détection…',
    'nav.methodology': 'Méthodologie',
    'hero.h1': "Détecteur d'images et vidéos IA : voyez ce que le fichier a laissé",
    'hero.lead':
      "Déposez une image ou vidéo originale. AICheck365 inspecte C2PA, EXIF, XMP, texte PNG, paramètres de génération et les conteneurs vidéo pour y trouver des indices d'origine.",
    'hero.privacy':
      'Les fichiers sont traités dans votre navigateur et ne quittent jamais votre appareil.',
    'hero.cta.primary': 'Déposer un fichier original',
    'hero.cta.secondary': "D'abord inspecter un vrai exemple",
    // result page keys
    'result.state.a': "Références d'origine vérifiables trouvées",
    'result.state.b': "Métadonnées liées à l'IA trouvées",
    'result.state.c': "Aucun signal d'origine identifiable trouvé",
    'result.state.d': "La déclaration d'origine n'a pas pu être vérifiée",
    'result.state.c.note':
      "Cela ne prouve pas que le fichier a été créé par un humain. Les informations de provenance peuvent ne jamais avoir été écrites, ou avoir été supprimées lors d'une capture d'écran, d'une compression, d'un transcodage ou d'une ré-exportation.",
    'result.state.d.note':
      "Le fichier contient des informations de provenance, mais la signature est invalide ou des champs sont en conflit — une conclusion d'origine définitive ne peut pas être établie.",
    'result.level': 'Niveau de preuve',
    'result.level.a': 'Signature numérique valide',
    'result.level.b': 'Signal faible (métadonnées non signées)',
    'result.level.c': 'Aucun signal identifiable trouvé',
    'result.level.d': 'Vérification échouée / conflit de champs',
    'result.found': 'Signaux trouvés',
    'result.notfound': 'Signaux non trouvés',
    'result.none': 'Aucun',
    'result.allfound': 'Signaux trouvés dans toutes les couches',
    'result.limits': 'Limitations',
    'result.next': 'Prochaines étapes',
    'result.clues': 'Indices de propagation et de modification',
    'result.clues.none':
      "Aucun indice évident de modification ou de propagation trouvé (cela ne prouve ni n'infirme que le fichier a été traité).",
    'result.expert': 'Mode expert',
    'layer.c2pa': 'Signature numérique C2PA',
    'layer.png': 'Paramètres de génération PNG',
    'layer.mp4': 'Conteneur vidéo / SEI',
    'next.c.0': "Confirmer s'il s'agit d'un fichier original",
    'next.c.1': 'Essayer de trouver la version publiée la plus ancienne',
    'next.c.2': "Vérifier s'il s'agit d'une capture d'écran",
    'next.c.3': 'Vérifier la compression par les applications de messagerie',
    'next.c.4': "Utiliser les artefacts visuels avec précaution — ne pas s'y fier seul",
    'next.c.5': 'Consulter les marqueurs connus pour la plateforme concernée',
    'next.c.6': "Comparer avec d'autres copies sourcées",
    'next.ab.0': 'Rechercher la signification de ce champ',
    'next.ab.1': "Consulter l'archive d'empreintes de plateforme",
    'next.ab.2': 'Comparer les déclarations de provenance entre plateformes',
    'next.ab.3': 'Consulter des exemples authentiques de la même plateforme',
    'next.ab.4': 'Exporter le rapport de détection',
  },

  // ── Spanish ──────────────────────────────────────────────────────
  es: {
    'nav.tool': 'Detector',
    'nav.platforms': 'Guías de Plataformas',
    'nav.tools': 'Herramientas',
    'nav.blog': 'Blog',
    'nav.about': 'Acerca de',
    'nav.privacy': 'Privacidad',
    'nav.terms': 'Términos',
    'nav.contact': 'Contacto',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · Las imágenes y videos se analizan localmente en tu navegador`,
    'page.title': 'AICheck365 · Detector de Imágenes y Videos IA Gratis',
    'page.description':
      'Detector de imágenes y videos IA gratis: comprueba si una imagen es IA revisando EXIF, XMP, C2PA, texto PNG y metadatos MP4/MOV en tu navegador. Sin subidas.',
    eyebrow: 'Detección de origen IA de imágenes/videos',
    'metric.uploads.value': '0',
    'metric.uploads.label': 'Subidas al servidor',
    'metric.local.value': '100%',
    'metric.local.label': 'Procesamiento local',
    'trust.privacy': 'Privacidad primero',
    'trust.privacy.desc': 'Los archivos solo se leen dentro de tu navegador',
    'trust.original': 'Mejor con originales',
    'trust.original.desc': 'Los archivos sin modificar retienen más señales detectables',
    'trust.explain': 'Resultados explicables',
    'trust.explain.desc': 'Muestra fuente de señal, confianza y detalles de campo',
    notice:
      '<strong>Importante:</strong> Este no es un detector IA universal. Solo usa señales EXIF / XMP / bloques de texto PNG / nombre de archivo como indicadores suplementarios. Si la imagen fue comprimida por redes sociales, capturada en pantalla, re-exportada o se eliminaron sus metadatos, la mayoría de las señales desaparecerán.',
    'upload.title': 'Subir imagen/video',
    'upload.subtitle':
      'Selecciona una imagen o video y haz clic en Analizar. Todo el procesamiento ocurre localmente.',
    'upload.zone.title': 'Haz clic, arrastra o pega una imagen/video aquí',
    'upload.zone.formats':
      'JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A compatibles',
    'upload.button': 'Analizar',
    'upload.status.init': 'Inicializando…',
    'platforms.title': 'Plataformas / Herramientas detectables',
    'platforms.desc':
      'Esto solo representa el <strong>rango de patrones de rastro actualmente detectables</strong>. No cubre todas las plataformas IA ni puede determinar autenticidad solo por píxeles.',
    'signals.title': 'Tipos de señales compatibles',
    'formats.title': 'Formatos compatibles',
    'results.title': 'Resultados de detección',
    'results.subtitle':
      'Los resultados listan señales coincidentes, niveles de confianza, detalles de campo y limitaciones.',
    'results.empty':
      'Prueba con una imagen original. Cuanto menos procesada, más señales detectables conserva.',
    skeleton: 'Cargando…',
    'status.ready': 'Listo para analizar.',
    'status.error': 'Error de inicialización. Por favor actualiza.',
    'status.no_file': 'No se ha seleccionado ningún archivo.',
    'status.selected': 'Seleccionado: ',
    'status.analyzing': 'Analizando archivo localmente…',
    'status.done': 'Análisis completo.',
    'status.unsupported': 'Selecciona una imagen, video o archivo de audio compatible.',
    'btn.idle': 'Analizar',
    'btn.running': 'Analizando…',
    'report.ai_yes': 'Señales de origen IA detectadas',
    'report.ai_no': 'No se encontraron señales de origen IA conocidas',
    'report.no_signals':
      'No se detectaron señales de origen IA conocidas. Nota: esto no significa que el archivo no sea generado por IA.',
    'report.no_limitations': 'Sin limitaciones adicionales.',
    'report.label.filename': 'Nombre de archivo',
    'report.label.mime': 'Tipo MIME',
    'report.label.media_type': 'Tipo de medio',
    'report.label.mode': 'Modo',
    'report.label.signals': 'Cantidad de señales',
    'report.heading.signals': 'Señales coincidentes',
    'report.heading.limits': 'Limitaciones y notas de riesgo',
    'upload.files.selected': 'archivos seleccionados',
    'history.title': 'Detecciones recientes',
    'history.subtitle': 'Haz clic para revisar resultados anteriores (solo almacenados localmente)',
    'history.empty': 'Aún no hay detecciones recientes.',
    'share.button': '📋 Copiar informe',
    'share.copied': '✓ ¡Copiado!',
    'batch.files': 'archivos',
    'batch.ai_detected': 'con señales de IA',
    'video.frame_failed': 'El análisis de fotogramas de video no se completó',
    'video.no_frames': 'No se extrajeron fotogramas de video decodificables',
    'sample.soon': 'Ejemplos próximamente',
    'status.loading_engine': 'Cargando motor de detección…',
    'nav.methodology': 'Metodología',
    'hero.h1': 'Detector de imágenes y videos IA: mira lo que dejó el archivo',
    'hero.lead':
      'Comprueba gratis si una imagen o video es IA. Suelta el archivo original: AICheck365 inspecciona C2PA, EXIF, XMP, texto PNG, parámetros de generación y contenedores de video.',
    'hero.privacy': 'Los archivos se procesan en tu navegador y nunca salen de tu dispositivo.',
    'hero.cta.primary': 'Soltar un archivo original',
    'hero.cta.secondary': 'Primero inspeccionar un ejemplo real',
    // result page keys
    'result.state.a': 'Se encontraron credenciales de origen verificables',
    'result.state.b': 'Se encontraron metadatos relacionados con IA',
    'result.state.c': 'No se encontraron señales de origen identificables',
    'result.state.d': 'La declaración de origen no pudo verificarse',
    'result.state.c.note':
      'Esto no prueba que el archivo fue creado por un humano. La información de procedencia puede no haber sido escrita nunca, o puede haber sido eliminada durante una captura de pantalla, compresión, transcodificación o reexportación.',
    'result.state.d.note':
      'El archivo contiene información de procedencia, pero la firma no es válida o hay conflictos entre campos — no se puede emitir una conclusión de origen definitiva.',
    'result.level': 'Nivel de evidencia',
    'result.level.a': 'Firma digital válida',
    'result.level.b': 'Señal débil (metadatos sin firma)',
    'result.level.c': 'No se encontró señal identificable',
    'result.level.d': 'Verificación fallida / conflicto de campos',
    'result.found': 'Señales encontradas',
    'result.notfound': 'Señales no encontradas',
    'result.none': 'Ninguna',
    'result.allfound': 'Se encontraron señales en todas las capas',
    'result.limits': 'Limitaciones',
    'result.next': 'Próximos pasos',
    'result.clues': 'Pistas de propagación y edición',
    'result.clues.none':
      'No se encontraron pistas obvias de edición o propagación (esto no prueba ni refuta que el archivo fue procesado).',
    'result.expert': 'Modo experto',
    'layer.c2pa': 'Firma digital C2PA',
    'layer.png': 'Parámetros de generación PNG',
    'layer.mp4': 'Contenedor de video / SEI',
    'next.c.0': 'Confirmar si es un archivo original',
    'next.c.1': 'Intentar encontrar la versión publicada más antigua',
    'next.c.2': 'Verificar si es una captura de pantalla',
    'next.c.3': 'Verificar compresión por aplicaciones de mensajería',
    'next.c.4': 'Usar artefactos visuales con precaución — no confiar solo en ellos',
    'next.c.5': 'Revisar los marcadores conocidos de la plataforma correspondiente',
    'next.c.6': 'Comparar con otras copias con fuente conocida',
    'next.ab.0': 'Buscar el significado de este campo',
    'next.ab.1': 'Consultar el archivo de huellas de plataforma',
    'next.ab.2': 'Comparar declaraciones de procedencia entre plataformas',
    'next.ab.3': 'Revisar muestras auténticas de la misma plataforma',
    'next.ab.4': 'Exportar el informe de detección',
  },

  // ── Portuguese (Brazil) ──────────────────────────────────────────
  'pt-BR': {
    'nav.tool': 'Detector',
    'nav.platforms': 'Guias de Plataformas',
    'nav.tools': 'Ferramentas',
    'nav.blog': 'Blog',
    'nav.about': 'Sobre',
    'nav.privacy': 'Privacidade',
    'nav.terms': 'Termos',
    'nav.contact': 'Contato',
    'footer.note': `© ${new Date().getFullYear()} AICheck365 · Imagens e vídeos são analisados localmente no seu navegador`,
    'page.title': 'Detector de imagens e vídeos de IA grátis, no navegador | AICheck365',
    'page.description':
      'Detector de imagens e vídeos de IA grátis que roda no seu navegador: lê C2PA, metadados EXIF/XMP, textos PNG e MP4/MOV. Sem upload e sem cadastro.',
    eyebrow: 'Detecção de origem IA para imagens/vídeos',
    'metric.uploads.value': '0',
    'metric.uploads.label': 'Uploads para servidor',
    'metric.local.value': '100%',
    'metric.local.label': 'Processamento local',
    'trust.privacy': 'Privacidade em primeiro lugar',
    'trust.privacy.desc': 'Arquivos são lidos apenas dentro do seu navegador',
    'trust.original': 'Melhor com originais',
    'trust.original.desc': 'Arquivos não modificados retêm mais sinais detectáveis',
    'trust.explain': 'Resultados explicáveis',
    'trust.explain.desc': 'Mostra fonte do sinal, confiança e detalhes do campo',
    notice:
      '<strong>Importante:</strong> Não é um detector de IA universal. Usa apenas sinais EXIF / XMP / blocos de texto PNG / nome de arquivo como indicadores suplementares. Se a imagem foi comprimida por redes sociais, capturada em screenshot, re-exportada ou teve metadados removidos, a maioria dos sinais desaparecerá.',
    'upload.title': 'Enviar imagem/vídeo',
    'upload.subtitle':
      'Selecione uma imagem ou vídeo e clique em Analisar. Todo o processamento ocorre localmente.',
    'upload.zone.title': 'Clique, arraste ou cole uma imagem/vídeo aqui',
    'upload.zone.formats':
      'JPEG / PNG / WebP / GIF / BMP / TIFF / MP4 / MOV / M4V / WebM / AVI / MP3 / WAV / M4A suportados',
    'upload.button': 'Analisar',
    'upload.status.init': 'Inicializando…',
    'platforms.title': 'Plataformas / Ferramentas detectáveis',
    'platforms.desc':
      'Representa apenas o <strong>alcance dos padrões de rastro atualmente detectáveis</strong>. Não cobre todas as plataformas de IA e não pode determinar autenticidade apenas por pixels.',
    'signals.title': 'Tipos de sinais suportados',
    'formats.title': 'Formatos suportados',
    'results.title': 'Resultados de detecção',
    'results.subtitle':
      'Os resultados listam sinais correspondentes, níveis de confiança, detalhes de campo e limitações.',
    'results.empty':
      'Tente com uma imagem original. Quanto menos processada, mais sinais detectáveis ela retém.',
    skeleton: 'Carregando…',
    'status.ready': 'Pronto para analisar.',
    'status.error': 'Falha na inicialização. Por favor atualize a página.',
    'status.no_file': 'Nenhum arquivo selecionado.',
    'status.selected': 'Selecionado: ',
    'status.analyzing': 'Analisando arquivo localmente…',
    'status.done': 'Análise concluída.',
    'status.unsupported': 'Selecione uma imagem, vídeo ou arquivo de áudio compatível.',
    'btn.idle': 'Analisar',
    'btn.running': 'Analisando…',
    'report.ai_yes': 'Sinais de origem IA detectados',
    'report.ai_no': 'Nenhum sinal de origem IA conhecido encontrado',
    'report.no_signals':
      'Nenhum sinal de origem IA conhecido detectado. Nota: isso não significa que o arquivo não seja gerado por IA.',
    'report.no_limitations': 'Sem limitações adicionais.',
    'report.label.filename': 'Nome do arquivo',
    'report.label.mime': 'Tipo MIME',
    'report.label.media_type': 'Tipo de mídia',
    'report.label.mode': 'Modo',
    'report.label.signals': 'Contagem de sinais',
    'report.heading.signals': 'Sinais correspondentes',
    'report.heading.limits': 'Limitações e notas de risco',
    'upload.files.selected': 'arquivos selecionados',
    'history.title': 'Detecções recentes',
    'history.subtitle':
      'Clique para revisar resultados anteriores (armazenados somente localmente)',
    'history.empty': 'Ainda não há detecções recentes.',
    'share.button': '📋 Copiar relatório',
    'share.copied': '✓ Copiado!',
    'batch.files': 'arquivos',
    'batch.ai_detected': 'com sinais de IA',
    'video.frame_failed': 'A análise de quadros de vídeo não foi concluída',
    'video.no_frames': 'Nenhum quadro de vídeo decodificável foi extraído',
    'sample.soon': 'Amostras em breve',
    'status.loading_engine': 'Carregando motor de detecção…',
    'nav.methodology': 'Metodologia',
    'hero.h1': 'Detector de imagens e vídeos de IA: veja o que o arquivo deixou',
    'hero.lead':
      'Solte uma imagem ou vídeo original. O AICheck365 inspeciona C2PA, EXIF, XMP, texto PNG, parâmetros de geração e contêineres de vídeo em busca de pistas de origem.',
    'hero.privacy': 'Os arquivos são processados no seu navegador e nunca saem do seu dispositivo.',
    'hero.cta.primary': 'Soltar um arquivo original',
    'hero.cta.secondary': 'Primeiro inspecionar uma amostra real',
    // result page keys
    'result.state.a': 'Credenciais de origem verificáveis encontradas',
    'result.state.b': 'Metadados relacionados à IA encontrados',
    'result.state.c': 'Nenhum sinal de origem identificável encontrado',
    'result.state.d': 'A declaração de origem não pôde ser verificada',
    'result.state.c.note':
      'Isso não prova que o arquivo foi criado por um humano. As informações de proveniência podem nunca ter sido gravadas, ou podem ter sido removidas durante uma captura de tela, compressão, transcodificação ou reexportação.',
    'result.state.d.note':
      'O arquivo contém informações de proveniência, mas a assinatura é inválida ou há conflitos entre campos — uma conclusão definitiva sobre a origem não pode ser estabelecida.',
    'result.level': 'Nível de evidência',
    'result.level.a': 'Assinatura digital válida',
    'result.level.b': 'Sinal fraco (metadados não assinados)',
    'result.level.c': 'Nenhum sinal identificável encontrado',
    'result.level.d': 'Verificação falhou / conflito de campos',
    'result.found': 'Sinais encontrados',
    'result.notfound': 'Sinais não encontrados',
    'result.none': 'Nenhum',
    'result.allfound': 'Sinais encontrados em todas as camadas',
    'result.limits': 'Limitações',
    'result.next': 'Próximas etapas',
    'result.clues': 'Pistas de propagação e edição',
    'result.clues.none':
      'Nenhuma pista óbvia de edição ou propagação encontrada (isso não prova nem refuta que o arquivo foi processado).',
    'result.expert': 'Modo especialista',
    'layer.c2pa': 'Assinatura digital C2PA',
    'layer.png': 'Parâmetros de geração PNG',
    'layer.mp4': 'Contêiner de vídeo / SEI',
    'next.c.0': 'Confirmar se é um arquivo original',
    'next.c.1': 'Tentar encontrar a versão publicada mais antiga',
    'next.c.2': 'Verificar se é uma captura de tela',
    'next.c.3': 'Verificar compressão por aplicativos de mensagens',
    'next.c.4': 'Usar artefatos visuais com cautela — não confiar somente neles',
    'next.c.5': 'Revisar os marcadores conhecidos da plataforma correspondente',
    'next.c.6': 'Comparar com outras cópias com fonte conhecida',
    'next.ab.0': 'Pesquisar o significado deste campo',
    'next.ab.1': 'Consultar o arquivo de impressões da plataforma',
    'next.ab.2': 'Comparar declarações de proveniência entre plataformas',
    'next.ab.3': 'Revisar amostras autênticas da mesma plataforma',
    'next.ab.4': 'Exportar o relatório de detecção',
  },
};

// ─── Receipt export button labels (merged into the translations above) ──
const RECEIPT_LABELS = {
  'zh-CN': {
    'receipt.btn.text': '复制文字摘要',
    'receipt.btn.cite': '复制引用格式',
    'receipt.btn.json': '下载 JSON',
    'receipt.btn.png': '下载 PNG',
    'receipt.btn.print': '打印 / PDF',
  },
  'zh-TW': {
    'receipt.btn.text': '複製文字摘要',
    'receipt.btn.cite': '複製引用格式',
    'receipt.btn.json': '下載 JSON',
    'receipt.btn.png': '下載 PNG',
    'receipt.btn.print': '列印 / PDF',
  },
  en: {
    'receipt.btn.text': 'Copy text summary',
    'receipt.btn.cite': 'Copy citation',
    'receipt.btn.json': 'Download JSON',
    'receipt.btn.png': 'Download PNG',
    'receipt.btn.print': 'Print / PDF',
  },
  ja: {
    'receipt.btn.text': 'テキスト要約をコピー',
    'receipt.btn.cite': '引用形式をコピー',
    'receipt.btn.json': 'JSON をダウンロード',
    'receipt.btn.png': 'PNG をダウンロード',
    'receipt.btn.print': '印刷 / PDF',
  },
  ko: {
    'receipt.btn.text': '텍스트 요약 복사',
    'receipt.btn.cite': '인용 형식 복사',
    'receipt.btn.json': 'JSON 다운로드',
    'receipt.btn.png': 'PNG 다운로드',
    'receipt.btn.print': '인쇄 / PDF',
  },
  de: {
    'receipt.btn.text': 'Textzusammenfassung kopieren',
    'receipt.btn.cite': 'Zitation kopieren',
    'receipt.btn.json': 'JSON herunterladen',
    'receipt.btn.png': 'PNG herunterladen',
    'receipt.btn.print': 'Drucken / PDF',
  },
  fr: {
    'receipt.btn.text': 'Copier le résumé texte',
    'receipt.btn.cite': 'Copier la citation',
    'receipt.btn.json': 'Télécharger le JSON',
    'receipt.btn.png': 'Télécharger le PNG',
    'receipt.btn.print': 'Imprimer / PDF',
  },
  es: {
    'receipt.btn.text': 'Copiar resumen de texto',
    'receipt.btn.cite': 'Copiar cita',
    'receipt.btn.json': 'Descargar JSON',
    'receipt.btn.png': 'Descargar PNG',
    'receipt.btn.print': 'Imprimir / PDF',
  },
  'pt-BR': {
    'receipt.btn.text': 'Copiar resumo em texto',
    'receipt.btn.cite': 'Copiar citação',
    'receipt.btn.json': 'Baixar JSON',
    'receipt.btn.png': 'Baixar PNG',
    'receipt.btn.print': 'Imprimir / PDF',
  },
};
for (const [lang, labels] of Object.entries(RECEIPT_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

// ─── Result-page related-reading row + state-D conflict labels (merged above) ──
const RESULT_LABELS = {
  'zh-CN': {
    'result.related': '相关阅读',
    'result.related.platform': '查看该平台检测指南',
    'result.related.platforms': '全部平台指南',
    'result.related.guide': '相关检测指南',
    'result.related.methodology': '方法论与限制',
    'result.conflict': '失败 / 冲突详情',
    'result.conflict.signature': '数字签名验证失败：来源声明存在，但无法被验证。',
    'result.conflict.fields': '字段之间存在冲突：例如相机 EXIF 与 AI 工具标记同时出现。',
  },
  'zh-TW': {
    'result.related': '相關閱讀',
    'result.related.platform': '查看該平台檢測指南',
    'result.related.platforms': '全部平台指南',
    'result.related.guide': '相關檢測指南',
    'result.related.methodology': '方法論與限制',
    'result.conflict': '失敗 / 衝突詳情',
    'result.conflict.signature': '數位簽名驗證失敗：來源聲明存在，但無法被驗證。',
    'result.conflict.fields': '欄位之間存在衝突：例如相機 EXIF 與 AI 工具標記同時出現。',
  },
  en: {
    'result.related': 'Related reading',
    'result.related.platform': 'View this platform’s guide',
    'result.related.platforms': 'All platform guides',
    'result.related.guide': 'Related detection guide',
    'result.related.methodology': 'Methodology & limits',
    'result.conflict': 'Failure / conflict details',
    'result.conflict.signature':
      'Signature validation failed: a provenance claim exists but cannot be verified.',
    'result.conflict.fields':
      'Fields conflict: e.g. camera EXIF and an AI-tool marker appear together.',
  },
  ja: {
    'result.related': '関連情報',
    'result.related.platform': 'このプラットフォームの検出ガイド',
    'result.related.platforms': 'すべてのプラットフォームガイド',
    'result.related.guide': '関連する検出ガイド',
    'result.related.methodology': '方法論と制限',
    'result.conflict': '失敗 / 競合の詳細',
    'result.conflict.signature': '署名の検証に失敗：出所の主張は存在しますが、検証できません。',
    'result.conflict.fields':
      'フィールドの競合：例えばカメラ EXIF と AI ツールのマーカーが同時に存在します。',
  },
  ko: {
    'result.related': '관련 읽을거리',
    'result.related.platform': '이 플랫폼 감지 가이드 보기',
    'result.related.platforms': '전체 플랫폼 가이드',
    'result.related.guide': '관련 감지 가이드',
    'result.related.methodology': '방법론과 한계',
    'result.conflict': '실패 / 충돌 상세',
    'result.conflict.signature': '서명 검증 실패: 출처 주장은 있으나 검증할 수 없습니다.',
    'result.conflict.fields': '필드 충돌: 예를 들어 카메라 EXIF와 AI 도구 표시가 함께 나타납니다.',
  },
  de: {
    'result.related': 'Weiterführende Informationen',
    'result.related.platform': 'Leitfaden zu dieser Plattform',
    'result.related.platforms': 'Alle Plattform-Guides',
    'result.related.guide': 'Passender Erkennungs-Guide',
    'result.related.methodology': 'Methodik & Grenzen',
    'result.conflict': 'Fehler- / Konfliktdetails',
    'result.conflict.signature':
      'Signaturprüfung fehlgeschlagen: Eine Herkunftsangabe existiert, kann aber nicht verifiziert werden.',
    'result.conflict.fields':
      'Feldkonflikt: z. B. Kamera-EXIF und ein AI-Tool-Marker treten gemeinsam auf.',
  },
  fr: {
    'result.related': 'À lire aussi',
    'result.related.platform': 'Voir le guide de cette plateforme',
    'result.related.platforms': 'Tous les guides plateformes',
    'result.related.guide': 'Guide de détection associé',
    'result.related.methodology': 'Méthodologie et limites',
    'result.conflict': 'Détails de l’échec / du conflit',
    'result.conflict.signature':
      'Échec de la validation de signature : une revendication d’origine existe mais ne peut être vérifiée.',
    'result.conflict.fields':
      'Conflit de champs : par ex. EXIF d’appareil photo et marqueur d’outil IA présents ensemble.',
  },
  es: {
    'result.related': 'Lecturas relacionadas',
    'result.related.platform': 'Ver la guía de esta plataforma',
    'result.related.platforms': 'Todas las guías de plataformas',
    'result.related.guide': 'Guía de detección relacionada',
    'result.related.methodology': 'Metodología y límites',
    'result.conflict': 'Detalles del fallo / conflicto',
    'result.conflict.signature':
      'Falló la validación de la firma: existe una declaración de origen pero no puede verificarse.',
    'result.conflict.fields':
      'Conflicto de campos: p. ej. EXIF de cámara y un marcador de herramienta IA aparecen juntos.',
  },
  'pt-BR': {
    'result.related': 'Leituras relacionadas',
    'result.related.platform': 'Ver o guia desta plataforma',
    'result.related.platforms': 'Todos os guias de plataformas',
    'result.related.guide': 'Guia de detecção relacionado',
    'result.related.methodology': 'Metodologia e limites',
    'result.conflict': 'Detalhes da falha / conflito',
    'result.conflict.signature':
      'Falha na validação da assinatura: existe uma declaração de origem, mas não pode ser verificada.',
    'result.conflict.fields':
      'Conflito de campos: ex. EXIF de câmera e um marcador de ferramenta de IA aparecem juntos.',
  },
};
for (const [lang, labels] of Object.entries(RESULT_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

// ─── Declared origin, heuristic-only and expired-certificate labels ──
const ORIGIN_LABELS = {
  'zh-CN': {
    'result.origin': '文件声明的来源',
    'result.origin.model': '模型',
    'result.origin.tool': '工具或厂商',
    'result.origin.scope': '精确程度',
    'result.origin.signature': 'C2PA 签名',
    'result.origin.field': '依据字段',
    'result.origin.scope.model_id': '具体模型',
    'result.origin.scope.backend': '后端或软件版本',
    'result.origin.scope.series': '模型系列',
    'result.origin.scope.provider': '只写明工具或厂商',
    'result.origin.scope.ai_only': '只写明由 AI 生成',
    'result.origin.signature.trusted': '有效，签发者在信任列表内',
    'result.origin.signature.valid': '有效',
    'result.origin.signature.valid_untrusted': '有效，签发者不在本站信任列表内',
    'result.origin.signature.expired': '证书已过期',
    'result.origin.signature.invalid': '未通过校验',
    'result.heuristic': '启发式线索',
    'result.heuristic.state': '仅有启发式线索',
    'result.heuristic.level': '启发式线索（文件未声明）',
    'result.heuristic.note':
      '这些线索来自文件名、缺失的相机字段或画面统计。文件里没有写明由 AI 生成，不能据此下结论。',
    'result.expired.state': '签名证书已过期',
    'result.expired.level': '签名与内容一致，证书已过期',
    'result.expired.note':
      '签名与文件内容一致，说明签名之后没有被改动。但证书已过期，无法确认签名时证书是否有效，所以这份来源声明不能算已验证。',
  },
  'zh-TW': {
    'result.origin': '檔案聲明的來源',
    'result.origin.model': '模型',
    'result.origin.tool': '工具或廠商',
    'result.origin.scope': '精確程度',
    'result.origin.signature': 'C2PA 簽章',
    'result.origin.field': '依據欄位',
    'result.origin.scope.model_id': '具體模型',
    'result.origin.scope.backend': '後端或軟體版本',
    'result.origin.scope.series': '模型系列',
    'result.origin.scope.provider': '只寫明工具或廠商',
    'result.origin.scope.ai_only': '只寫明由 AI 生成',
    'result.origin.signature.trusted': '有效，簽署者在信任清單內',
    'result.origin.signature.valid': '有效',
    'result.origin.signature.valid_untrusted': '有效，簽署者不在本站信任清單內',
    'result.origin.signature.expired': '憑證已過期',
    'result.origin.signature.invalid': '未通過驗證',
    'result.heuristic': '啟發式線索',
    'result.heuristic.state': '僅有啟發式線索',
    'result.heuristic.level': '啟發式線索（檔案未聲明）',
    'result.heuristic.note':
      '這些線索來自檔名、缺少的相機欄位或畫面統計。檔案裡沒有寫明由 AI 生成，不能據此下結論。',
    'result.expired.state': '簽章憑證已過期',
    'result.expired.level': '簽章與內容一致，憑證已過期',
    'result.expired.note':
      '簽章與檔案內容一致，表示簽署之後沒有被改動。但憑證已過期，無法確認簽署時憑證是否有效，所以這份來源聲明不能算已驗證。',
  },
  en: {
    'result.origin': 'Origin declared by the file',
    'result.origin.model': 'Model',
    'result.origin.tool': 'Tool or vendor',
    'result.origin.scope': 'Precision',
    'result.origin.signature': 'C2PA signature',
    'result.origin.field': 'Evidence field',
    'result.origin.scope.model_id': 'Specific model',
    'result.origin.scope.backend': 'Backend or software version',
    'result.origin.scope.series': 'Model series',
    'result.origin.scope.provider': 'Tool or vendor only',
    'result.origin.scope.ai_only': 'AI-generated only, no tool named',
    'result.origin.signature.trusted': 'Valid, signer on the trust list',
    'result.origin.signature.valid': 'Valid',
    'result.origin.signature.valid_untrusted': 'Valid, signer not on this site’s trust list',
    'result.origin.signature.expired': 'Certificate expired',
    'result.origin.signature.invalid': 'Failed validation',
    'result.heuristic': 'Heuristic',
    'result.heuristic.state': 'Heuristic clues only',
    'result.heuristic.level': 'Heuristic clues (not declared by the file)',
    'result.heuristic.note':
      'These clues come from the file name, missing camera fields or image statistics. The file itself does not say it was made with AI, so they are not conclusive.',
    'result.expired.state': 'Signing certificate has expired',
    'result.expired.level': 'Signature matches the content, certificate expired',
    'result.expired.note':
      'The signature matches the file’s content, so nothing has changed since it was signed. But the certificate has expired, and we cannot confirm that it was valid at the time of signing. This origin claim does not count as verified.',
  },
  ja: {
    'result.origin': 'ファイルに記載された出所',
    'result.origin.model': 'モデル',
    'result.origin.tool': 'ツールまたは提供元',
    'result.origin.scope': '特定の細かさ',
    'result.origin.signature': 'C2PA 署名',
    'result.origin.field': '根拠のフィールド',
    'result.origin.scope.model_id': '具体的なモデル',
    'result.origin.scope.backend': 'バックエンドまたはソフトウェアのバージョン',
    'result.origin.scope.series': 'モデルシリーズ',
    'result.origin.scope.provider': 'ツールまたは提供元まで',
    'result.origin.scope.ai_only': 'AI生成とだけ記載',
    'result.origin.signature.trusted': '有効（署名者は信頼リストに登録済み）',
    'result.origin.signature.valid': '有効',
    'result.origin.signature.valid_untrusted': '有効（署名者は当サイトの信頼リストに未登録）',
    'result.origin.signature.expired': '証明書の有効期限切れ',
    'result.origin.signature.invalid': '検証に失敗',
    'result.heuristic': 'ヒューリスティック',
    'result.heuristic.state': 'ヒューリスティックな手がかりのみ',
    'result.heuristic.level': 'ヒューリスティックな手がかり（ファイルに記載なし）',
    'result.heuristic.note':
      'ファイル名、カメラ情報の欠落、画像の統計から得た手がかりです。AIで作成したという記載はファイルにないため、これだけでは判断できません。',
    'result.expired.state': '署名証明書の有効期限切れ',
    'result.expired.level': '署名は内容と一致、証明書は期限切れ',
    'result.expired.note':
      '署名はファイルの内容と一致しており、署名後の変更はありません。ただし証明書の有効期限が切れており、署名時点で有効だったかを確認できないため、この出所の主張は検証済みとはいえません。',
  },
  ko: {
    'result.origin': '파일에 선언된 출처',
    'result.origin.model': '모델',
    'result.origin.tool': '도구 또는 업체',
    'result.origin.scope': '식별 수준',
    'result.origin.signature': 'C2PA 서명',
    'result.origin.field': '근거 필드',
    'result.origin.scope.model_id': '특정 모델',
    'result.origin.scope.backend': '백엔드 또는 소프트웨어 버전',
    'result.origin.scope.series': '모델 시리즈',
    'result.origin.scope.provider': '도구 또는 업체까지만',
    'result.origin.scope.ai_only': 'AI 생성 사실만 선언됨',
    'result.origin.signature.trusted': '유효함, 서명자가 신뢰 목록에 있음',
    'result.origin.signature.valid': '유효함',
    'result.origin.signature.valid_untrusted': '유효함, 서명자가 이 사이트의 신뢰 목록에 없음',
    'result.origin.signature.expired': '인증서 만료됨',
    'result.origin.signature.invalid': '검증 실패',
    'result.heuristic': '휴리스틱',
    'result.heuristic.state': '휴리스틱 단서만 있음',
    'result.heuristic.level': '휴리스틱 단서(파일에 선언되지 않음)',
    'result.heuristic.note':
      '파일 이름, 누락된 카메라 필드 또는 이미지 통계에서 얻은 단서입니다. 파일 자체에는 AI로 만들었다는 기록이 없으므로 이것만으로 결론을 내릴 수 없습니다.',
    'result.expired.state': '서명 인증서 만료됨',
    'result.expired.level': '서명은 내용과 일치, 인증서는 만료됨',
    'result.expired.note':
      '서명이 파일 내용과 일치하므로 서명 후에 변경되지 않았습니다. 하지만 인증서가 만료되어 서명 당시 유효했는지 확인할 수 없으므로, 이 출처 주장은 검증된 것으로 볼 수 없습니다.',
  },
  de: {
    'result.origin': 'In der Datei angegebene Herkunft',
    'result.origin.model': 'Modell',
    'result.origin.tool': 'Tool oder Anbieter',
    'result.origin.scope': 'Genauigkeit',
    'result.origin.signature': 'C2PA-Signatur',
    'result.origin.field': 'Belegfeld',
    'result.origin.scope.model_id': 'Konkretes Modell',
    'result.origin.scope.backend': 'Backend- oder Softwareversion',
    'result.origin.scope.series': 'Modellreihe',
    'result.origin.scope.provider': 'Nur Tool oder Anbieter',
    'result.origin.scope.ai_only': 'Nur „KI-generiert“, kein Tool genannt',
    'result.origin.signature.trusted': 'Gültig, Unterzeichner auf der Vertrauensliste',
    'result.origin.signature.valid': 'Gültig',
    'result.origin.signature.valid_untrusted':
      'Gültig, Unterzeichner nicht auf der Vertrauensliste dieser Website',
    'result.origin.signature.expired': 'Zertifikat abgelaufen',
    'result.origin.signature.invalid': 'Prüfung fehlgeschlagen',
    'result.heuristic': 'Heuristisch',
    'result.heuristic.state': 'Nur heuristische Hinweise',
    'result.heuristic.level': 'Heuristische Hinweise (nicht in der Datei angegeben)',
    'result.heuristic.note':
      'Diese Hinweise stammen aus dem Dateinamen, fehlenden Kamerafeldern oder Bildstatistiken. Die Datei selbst gibt nicht an, mit KI erstellt worden zu sein. Sie sind daher kein Beweis.',
    'result.expired.state': 'Signaturzertifikat abgelaufen',
    'result.expired.level': 'Signatur passt zum Inhalt, Zertifikat abgelaufen',
    'result.expired.note':
      'Die Signatur passt zum Inhalt der Datei, seit dem Signieren wurde also nichts verändert. Das Zertifikat ist aber abgelaufen, und wir können nicht bestätigen, dass es beim Signieren gültig war. Diese Herkunftsangabe gilt daher nicht als verifiziert.',
  },
  fr: {
    'result.origin': 'Origine déclarée par le fichier',
    'result.origin.model': 'Modèle',
    'result.origin.tool': 'Outil ou éditeur',
    'result.origin.scope': 'Précision',
    'result.origin.signature': 'Signature C2PA',
    'result.origin.field': 'Champ de preuve',
    'result.origin.scope.model_id': 'Modèle précis',
    'result.origin.scope.backend': 'Version du backend ou du logiciel',
    'result.origin.scope.series': 'Série de modèles',
    'result.origin.scope.provider': 'Outil ou éditeur uniquement',
    'result.origin.scope.ai_only': 'Seulement « généré par IA », aucun outil indiqué',
    'result.origin.signature.trusted': 'Valide, signataire sur la liste de confiance',
    'result.origin.signature.valid': 'Valide',
    'result.origin.signature.valid_untrusted':
      'Valide, signataire absent de la liste de confiance de ce site',
    'result.origin.signature.expired': 'Certificat expiré',
    'result.origin.signature.invalid': 'Échec de la validation',
    'result.heuristic': 'Heuristique',
    'result.heuristic.state': 'Indices heuristiques uniquement',
    'result.heuristic.level': 'Indices heuristiques (non déclarés par le fichier)',
    'result.heuristic.note':
      'Ces indices viennent du nom du fichier, de champs d’appareil photo manquants ou de statistiques d’image. Le fichier lui-même n’indique pas avoir été créé par IA : ils ne suffisent donc pas à conclure.',
    'result.expired.state': 'Certificat de signature expiré',
    'result.expired.level': 'Signature conforme au contenu, certificat expiré',
    'result.expired.note':
      'La signature correspond au contenu du fichier : rien n’a changé depuis la signature. Mais le certificat a expiré et nous ne pouvons pas confirmer qu’il était valide au moment de la signature. Cette déclaration d’origine n’est donc pas considérée comme vérifiée.',
  },
  es: {
    'result.origin': 'Origen declarado por el archivo',
    'result.origin.model': 'Modelo',
    'result.origin.tool': 'Herramienta o proveedor',
    'result.origin.scope': 'Precisión',
    'result.origin.signature': 'Firma C2PA',
    'result.origin.field': 'Campo de evidencia',
    'result.origin.scope.model_id': 'Modelo concreto',
    'result.origin.scope.backend': 'Versión del backend o del software',
    'result.origin.scope.series': 'Serie de modelos',
    'result.origin.scope.provider': 'Solo herramienta o proveedor',
    'result.origin.scope.ai_only': 'Solo «generado con IA», sin herramienta',
    'result.origin.signature.trusted': 'Válida, firmante en la lista de confianza',
    'result.origin.signature.valid': 'Válida',
    'result.origin.signature.valid_untrusted':
      'Válida, firmante fuera de la lista de confianza de este sitio',
    'result.origin.signature.expired': 'Certificado caducado',
    'result.origin.signature.invalid': 'Validación fallida',
    'result.heuristic': 'Heurística',
    'result.heuristic.state': 'Solo pistas heurísticas',
    'result.heuristic.level': 'Pistas heurísticas (no declaradas por el archivo)',
    'result.heuristic.note':
      'Estas pistas provienen del nombre del archivo, de campos de cámara ausentes o de estadísticas de la imagen. El archivo no indica que se haya creado con IA, así que no son concluyentes.',
    'result.expired.state': 'Certificado de firma caducado',
    'result.expired.level': 'La firma coincide con el contenido, certificado caducado',
    'result.expired.note':
      'La firma coincide con el contenido del archivo, así que nada ha cambiado desde que se firmó. Pero el certificado ha caducado y no podemos confirmar que fuera válido en el momento de la firma. Esta declaración de origen no se considera verificada.',
  },
  'pt-BR': {
    'result.origin': 'Origem declarada pelo arquivo',
    'result.origin.model': 'Modelo',
    'result.origin.tool': 'Ferramenta ou fornecedor',
    'result.origin.scope': 'Precisão',
    'result.origin.signature': 'Assinatura C2PA',
    'result.origin.field': 'Campo de evidência',
    'result.origin.scope.model_id': 'Modelo específico',
    'result.origin.scope.backend': 'Versão do backend ou do software',
    'result.origin.scope.series': 'Série de modelos',
    'result.origin.scope.provider': 'Apenas ferramenta ou fornecedor',
    'result.origin.scope.ai_only': 'Apenas “gerado por IA”, sem ferramenta',
    'result.origin.signature.trusted': 'Válida, signatário na lista de confiança',
    'result.origin.signature.valid': 'Válida',
    'result.origin.signature.valid_untrusted':
      'Válida, signatário fora da lista de confiança deste site',
    'result.origin.signature.expired': 'Certificado expirado',
    'result.origin.signature.invalid': 'Falha na validação',
    'result.heuristic': 'Heurística',
    'result.heuristic.state': 'Apenas pistas heurísticas',
    'result.heuristic.level': 'Pistas heurísticas (não declaradas pelo arquivo)',
    'result.heuristic.note':
      'Essas pistas vêm do nome do arquivo, de campos de câmera ausentes ou de estatísticas da imagem. O arquivo não informa que foi criado com IA, portanto elas não são conclusivas.',
    'result.expired.state': 'Certificado de assinatura expirado',
    'result.expired.level': 'A assinatura corresponde ao conteúdo, certificado expirado',
    'result.expired.note':
      'A assinatura corresponde ao conteúdo do arquivo, portanto nada mudou desde que ele foi assinado. Mas o certificado expirou e não podemos confirmar que era válido no momento da assinatura. Esta declaração de origem não é considerada verificada.',
  },
};
for (const [lang, labels] of Object.entries(ORIGIN_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

// ─── Result-page SynthID Detector handoff (render.js renderSynthidHandoff) ──
const SYNTHID_LABELS = {
  'zh-CN': {
    'result.synthid.title': '再查一层：SynthID 水印',
    'result.synthid.partner':
      '这个文件的来源信号指向 SynthID 合作方（Google、OpenAI、NVIDIA、Kakao）。可以把同一个原文件上传到 Google 的 SynthID Detector，确认像素里的隐形水印是否还在。',
    'result.synthid.hint':
      '文件名等线索提到了 SynthID 合作方（Google、OpenAI、NVIDIA、Kakao）的工具，但文件里没有写明。可以把这个文件上传到 Google 的 SynthID Detector，查一下像素里有没有隐形水印。',
    'result.synthid.none':
      '元数据可能已被截图或压缩洗掉，但 SynthID 隐形水印织在像素里，通常还在。如果文件可能来自 Google、OpenAI、NVIDIA 或 Kakao，可以用 Google 的 SynthID Detector 再查一次。',
    'result.synthid.note': 'SynthID Detector 需要登录并把文件上传给 Google；本站不会代为上传。',
    'result.synthid.cta': '打开 SynthID Detector',
    'result.synthid.guide': 'SynthID Detector 使用说明',
  },
  'zh-TW': {
    'result.synthid.title': '再查一層：SynthID 浮水印',
    'result.synthid.partner':
      '這個檔案的來源訊號指向 SynthID 合作方（Google、OpenAI、NVIDIA、Kakao）。可以把同一個原始檔上傳到 Google 的 SynthID Detector，確認畫素裡的隱形浮水印是否還在。',
    'result.synthid.hint':
      '檔名等線索提到了 SynthID 合作方（Google、OpenAI、NVIDIA、Kakao）的工具，但檔案裡沒有寫明。可以把這個檔案上傳到 Google 的 SynthID Detector，查一下畫素裡有沒有隱形浮水印。',
    'result.synthid.none':
      'metadata 可能已被截圖或壓縮洗掉，但 SynthID 隱形浮水印織在畫素裡，通常還在。如果檔案可能來自 Google、OpenAI、NVIDIA 或 Kakao，可以用 Google 的 SynthID Detector 再查一次。',
    'result.synthid.note': 'SynthID Detector 需要登入並把檔案上傳給 Google；本站不會代為上傳。',
    'result.synthid.cta': '開啟 SynthID Detector',
    'result.synthid.guide': 'SynthID Detector 使用說明（簡體中文）',
  },
  en: {
    'result.synthid.title': 'One more layer: the SynthID watermark',
    'result.synthid.partner':
      'This file’s origin signals point to a SynthID partner (Google, OpenAI, NVIDIA or Kakao). Upload the same original file to Google’s SynthID Detector to confirm the invisible pixel watermark is still there.',
    'result.synthid.hint':
      'Clues such as the file name mention a tool from a SynthID partner (Google, OpenAI, NVIDIA or Kakao), but nothing in the file declares it. You can upload the file to Google’s SynthID Detector to check its pixels for an invisible watermark.',
    'result.synthid.none':
      'Screenshots and compression may have stripped the metadata, but the SynthID watermark is woven into the pixels and often survives. If the file may come from Google, OpenAI, NVIDIA or Kakao, check it with Google’s SynthID Detector.',
    'result.synthid.note':
      'SynthID Detector requires sign-in and uploads the file to Google. AICheck365 never uploads it for you.',
    'result.synthid.cta': 'Open SynthID Detector',
    'result.synthid.guide': 'How SynthID Detector works',
  },
  ja: {
    'result.synthid.title': 'もう一段の確認：SynthID 透かし',
    'result.synthid.partner':
      'このファイルの出所シグナルは SynthID 提携企業（Google、OpenAI、NVIDIA、Kakao）を示しています。同じ元ファイルを Google の SynthID Detector にアップロードすると、画素内の不可視透かしが残っているか確認できます。',
    'result.synthid.hint':
      'ファイル名などの手がかりには SynthID 提携企業（Google、OpenAI、NVIDIA、Kakao）のツール名がありますが、ファイル自体には記載がありません。このファイルを Google の SynthID Detector にアップロードすると、画素に不可視透かしがあるか確認できます。',
    'result.synthid.none':
      'スクリーンショットや圧縮でメタデータが消えていても、SynthID 透かしは画素に埋め込まれているため残っていることがあります。Google、OpenAI、NVIDIA、Kakao 由来の可能性があるなら、Google の SynthID Detector で確認してください。',
    'result.synthid.note':
      'SynthID Detector はログインが必要で、ファイルは Google にアップロードされます。AICheck365 が代わりにアップロードすることはありません。',
    'result.synthid.cta': 'SynthID Detector を開く',
    'result.synthid.guide': 'SynthID Detector の解説（英語）',
  },
  ko: {
    'result.synthid.title': '한 단계 더: SynthID 워터마크',
    'result.synthid.partner':
      '이 파일의 출처 신호는 SynthID 파트너(Google, OpenAI, NVIDIA, Kakao)를 가리킵니다. 같은 원본 파일을 Google의 SynthID Detector에 올려 픽셀 속 보이지 않는 워터마크가 남아 있는지 확인할 수 있습니다.',
    'result.synthid.hint':
      '파일 이름 등의 단서에 SynthID 파트너(Google, OpenAI, NVIDIA, Kakao)의 도구가 나오지만, 파일 자체에는 기록되어 있지 않습니다. 이 파일을 Google의 SynthID Detector에 올려 픽셀에 보이지 않는 워터마크가 있는지 확인할 수 있습니다.',
    'result.synthid.none':
      '스크린샷이나 압축으로 메타데이터가 지워졌더라도 SynthID 워터마크는 픽셀에 새겨져 있어 남아 있는 경우가 많습니다. Google, OpenAI, NVIDIA, Kakao에서 만든 파일일 수 있다면 Google의 SynthID Detector로 확인해 보세요.',
    'result.synthid.note':
      'SynthID Detector는 로그인이 필요하며 파일이 Google에 업로드됩니다. AICheck365가 대신 업로드하지 않습니다.',
    'result.synthid.cta': 'SynthID Detector 열기',
    'result.synthid.guide': 'SynthID Detector 설명(영어)',
  },
  de: {
    'result.synthid.title': 'Eine weitere Ebene: das SynthID-Wasserzeichen',
    'result.synthid.partner':
      'Die Herkunftssignale dieser Datei deuten auf einen SynthID-Partner (Google, OpenAI, NVIDIA oder Kakao). Laden Sie dieselbe Originaldatei in Googles SynthID Detector hoch, um zu prüfen, ob das unsichtbare Pixel-Wasserzeichen noch vorhanden ist.',
    'result.synthid.hint':
      'Hinweise wie der Dateiname nennen ein Tool eines SynthID-Partners (Google, OpenAI, NVIDIA oder Kakao), in der Datei selbst steht davon nichts. Sie können die Datei in Googles SynthID Detector hochladen und ihre Pixel auf ein unsichtbares Wasserzeichen prüfen.',
    'result.synthid.none':
      'Screenshots und Kompression haben die Metadaten womöglich entfernt, doch das SynthID-Wasserzeichen steckt in den Pixeln und bleibt oft erhalten. Könnte die Datei von Google, OpenAI, NVIDIA oder Kakao stammen, prüfen Sie sie mit Googles SynthID Detector.',
    'result.synthid.note':
      'SynthID Detector erfordert eine Anmeldung und lädt die Datei zu Google hoch. AICheck365 lädt sie nie für Sie hoch.',
    'result.synthid.cta': 'SynthID Detector öffnen',
    'result.synthid.guide': 'So funktioniert SynthID Detector (Englisch)',
  },
  fr: {
    'result.synthid.title': 'Une vérification de plus : le filigrane SynthID',
    'result.synthid.partner':
      "Les signaux d'origine de ce fichier pointent vers un partenaire SynthID (Google, OpenAI, NVIDIA ou Kakao). Importez le même fichier original dans SynthID Detector de Google pour vérifier que le filigrane invisible est toujours présent dans les pixels.",
    'result.synthid.hint':
      'Des indices comme le nom du fichier mentionnent un outil d’un partenaire SynthID (Google, OpenAI, NVIDIA ou Kakao), mais rien dans le fichier ne le déclare. Vous pouvez l’importer dans SynthID Detector de Google pour chercher un filigrane invisible dans ses pixels.',
    'result.synthid.none':
      "Les captures d'écran et la compression ont peut-être effacé les métadonnées, mais le filigrane SynthID est inscrit dans les pixels et survit souvent. Si le fichier peut venir de Google, OpenAI, NVIDIA ou Kakao, vérifiez-le avec SynthID Detector de Google.",
    'result.synthid.note':
      "SynthID Detector exige une connexion et envoie le fichier à Google. AICheck365 ne l'envoie jamais à votre place.",
    'result.synthid.cta': 'Ouvrir SynthID Detector',
    'result.synthid.guide': 'Comprendre SynthID Detector (en anglais)',
  },
  es: {
    'result.synthid.title': 'Una capa más: la marca de agua SynthID',
    'result.synthid.partner':
      'Las señales de origen de este archivo apuntan a un socio de SynthID (Google, OpenAI, NVIDIA o Kakao). Sube el mismo archivo original a SynthID Detector de Google para confirmar que la marca de agua invisible sigue en los píxeles.',
    'result.synthid.hint':
      'Pistas como el nombre del archivo mencionan una herramienta de un socio de SynthID (Google, OpenAI, NVIDIA o Kakao), pero nada en el archivo lo declara. Puedes subirlo a SynthID Detector de Google para comprobar si sus píxeles contienen una marca de agua invisible.',
    'result.synthid.none':
      'Las capturas de pantalla y la compresión pueden haber borrado los metadatos, pero la marca de agua SynthID está tejida en los píxeles y suele sobrevivir. Si el archivo puede venir de Google, OpenAI, NVIDIA o Kakao, compruébalo con SynthID Detector de Google.',
    'result.synthid.note':
      'SynthID Detector requiere iniciar sesión y sube el archivo a Google. AICheck365 nunca lo sube por ti.',
    'result.synthid.cta': 'Abrir SynthID Detector',
    'result.synthid.guide': 'Cómo funciona SynthID Detector (en inglés)',
  },
  'pt-BR': {
    'result.synthid.title': 'Mais uma camada: a marca d’água SynthID',
    'result.synthid.partner':
      'Os sinais de origem deste arquivo apontam para um parceiro do SynthID (Google, OpenAI, NVIDIA ou Kakao). Envie o mesmo arquivo original ao SynthID Detector do Google para confirmar se a marca d’água invisível ainda está nos pixels.',
    'result.synthid.hint':
      'Pistas como o nome do arquivo mencionam uma ferramenta de um parceiro do SynthID (Google, OpenAI, NVIDIA ou Kakao), mas nada no arquivo declara isso. Você pode enviá-lo ao SynthID Detector do Google para verificar se há uma marca d’água invisível nos pixels.',
    'result.synthid.none':
      'Capturas de tela e compressão podem ter apagado os metadados, mas a marca d’água SynthID fica nos pixels e costuma sobreviver. Se o arquivo pode ter vindo do Google, OpenAI, NVIDIA ou Kakao, verifique-o no SynthID Detector do Google.',
    'result.synthid.note':
      'O SynthID Detector exige login e envia o arquivo ao Google. O AICheck365 nunca envia por você.',
    'result.synthid.cta': 'Abrir o SynthID Detector',
    'result.synthid.guide': 'Como funciona o SynthID Detector (em inglês)',
  },
};
for (const [lang, labels] of Object.entries(SYNTHID_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

// ─── Self-healing engine loader & inline retry labels (merged above) ──
const LOADER_RETRY_LABELS = {
  'zh-CN': {
    'status.engine_load_failed': '本地检测引擎加载失败，请检查网络后重试。',
    'status.analysis_failed': '文件分析未能完成，请重试或更换文件。',
    'status.sample_load_failed': '样本加载失败，请检查网络后重试。',
    'status.retry': '重试',
    'video.frame_failed_detail': '视频帧水印分析未能完成，容器元数据结果仍可查看。',
    'video.retry_frames': '重试视频帧分析',
  },
  'zh-TW': {
    'status.engine_load_failed': '本機偵測引擎載入失敗，請檢查網路後重試。',
    'status.analysis_failed': '檔案分析未能完成，請重試或更換檔案。',
    'status.sample_load_failed': '樣本載入失敗，請檢查網路後重試。',
    'status.retry': '重試',
    'video.frame_failed_detail': '影片幀浮水印分析未能完成，容器元數據結果仍可查看。',
    'video.retry_frames': '重試影片幀分析',
  },
  en: {
    'status.engine_load_failed':
      'Could not load the local detection engine. Check your connection and try again.',
    'status.analysis_failed': 'File analysis could not be completed. Please try again.',
    'status.sample_load_failed':
      'Could not load the sample file. Check your connection and try again.',
    'status.retry': 'Retry',
    'video.frame_failed_detail':
      'Video frame watermark extraction could not be completed. Container metadata results above remain available.',
    'video.retry_frames': 'Retry frame extraction',
  },
  ja: {
    'status.engine_load_failed':
      'ローカル検出エンジンの読み込みに失敗しました。通信環境を確認して再試行してください。',
    'status.analysis_failed': 'ファイルの分析を完了できませんでした。もう一度お試しください。',
    'status.sample_load_failed':
      'サンプルファイルの読み込みに失敗しました。もう一度お試しください。',
    'status.retry': '再試行',
    'video.frame_failed_detail':
      '動画フレームの透かし分析を完了できませんでした。コンテナのメタデータ結果は引き続き確認できます。',
    'video.retry_frames': 'フレーム分析を再試行',
  },
  ko: {
    'status.engine_load_failed':
      '로컬 감지 엔진을 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.',
    'status.analysis_failed': '파일 분석을 완료하지 못했습니다. 다시 시도해 주세요.',
    'status.sample_load_failed': '샘플 파일을 불러오지 못했습니다. 다시 시도해 주세요.',
    'status.retry': '다시 시도',
    'video.frame_failed_detail':
      '동영상 프레임 워터마크 분석을 완료하지 못했습니다. 위의 컨테이너 메타데이터 결과는 계속 확인할 수 있습니다.',
    'video.retry_frames': '프레임 분석 다시 시도',
  },
  de: {
    'status.engine_load_failed':
      'Die lokale Erkennungs-Engine konnte nicht geladen werden. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.',
    'status.analysis_failed':
      'Die Dateianalyse konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.',
    'status.sample_load_failed':
      'Die Beispieldatei konnte nicht geladen werden. Bitte versuchen Sie es erneut.',
    'status.retry': 'Erneut versuchen',
    'video.frame_failed_detail':
      'Die Video-Frame-Wasserzeichenanalyse konnte nicht abgeschlossen werden. Die Container-Metadaten oben bleiben verfügbar.',
    'video.retry_frames': 'Frame-Analyse wiederholen',
  },
  fr: {
    'status.engine_load_failed':
      'Impossible de charger le moteur de détection local. Vérifiez votre connexion et réessayez.',
    'status.analysis_failed': 'L’analyse du fichier n’a pas pu aboutir. Veuillez réessayer.',
    'status.sample_load_failed': 'Impossible de charger le fichier d’exemple. Veuillez réessayer.',
    'status.retry': 'Réessayer',
    'video.frame_failed_detail':
      'L’extraction des images vidéo n’a pas pu aboutir. Les métadonnées du conteneur ci-dessus restent disponibles.',
    'video.retry_frames': 'Réessayer l’analyse des images',
  },
  es: {
    'status.engine_load_failed':
      'No se pudo cargar el motor de detección local. Comprueba tu conexión e inténtalo de nuevo.',
    'status.analysis_failed': 'No se pudo completar el análisis del archivo. Inténtalo de nuevo.',
    'status.sample_load_failed': 'No se pudo cargar el archivo de muestra. Inténtalo de nuevo.',
    'status.retry': 'Reintentar',
    'video.frame_failed_detail':
      'No se pudo completar el análisis de fotogramas del vídeo. Los metadatos del contenedor siguen disponibles arriba.',
    'video.retry_frames': 'Reintentar análisis de fotogramas',
  },
  'pt-BR': {
    'status.engine_load_failed':
      'Não foi possível carregar o mecanismo local de detecção. Verifique sua conexão e tente novamente.',
    'status.analysis_failed': 'Não foi possível concluir a análise do arquivo. Tente novamente.',
    'status.sample_load_failed': 'Não foi possível carregar o arquivo de exemplo. Tente novamente.',
    'status.retry': 'Tentar novamente',
    'video.frame_failed_detail':
      'Não foi possível concluir a extração de quadros do vídeo. Os metadados do contêiner acima continuam disponíveis.',
    'video.retry_frames': 'Tentar extração de quadros novamente',
  },
};
for (const [lang, labels] of Object.entries(LOADER_RETRY_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

// ─── Paste, additive queue chips, and cancel controls (merged above) ──
const DETECTOR_QUEUE_CANCEL_LABELS = {
  'zh-CN': {
    'upload.zone.paste_hint': '支持 Ctrl+V / ⌘V 粘贴 · 单个文件拖入或粘贴即自动检测',
    'queue.remove_aria': '移除',
    'queue.clear_all': '清空全部',
    'btn.cancel': '取消',
    'status.cancelled': '检测已取消。',
  },
  'zh-TW': {
    'upload.zone.paste_hint': '支援 Ctrl+V / ⌘V 貼上 · 單一檔案拖入或貼上即自動偵測',
    'queue.remove_aria': '移除',
    'queue.clear_all': '清除全部',
    'btn.cancel': '取消',
    'status.cancelled': '偵測已取消。',
  },
  en: {
    'upload.zone.paste_hint': 'Supports Ctrl+V / ⌘V paste · Single drop or paste auto-analyzes',
    'queue.remove_aria': 'Remove',
    'queue.clear_all': 'Clear all',
    'btn.cancel': 'Cancel',
    'status.cancelled': 'Analysis cancelled.',
  },
  ja: {
    'upload.zone.paste_hint': 'Ctrl+V / ⌘V で貼り付け対応 · 1件のドロップ/貼り付けで自動検出',
    'queue.remove_aria': '削除',
    'queue.clear_all': 'すべてクリア',
    'btn.cancel': 'キャンセル',
    'status.cancelled': '検出をキャンセルしました。',
  },
  ko: {
    'upload.zone.paste_hint': 'Ctrl+V / ⌘V 붙여넣기 지원 · 단일 파일 드롭/붙여넣기 시 자동 분석',
    'queue.remove_aria': '제거',
    'queue.clear_all': '모두 지우기',
    'btn.cancel': '취소',
    'status.cancelled': '분석이 취소되었습니다.',
  },
  de: {
    'upload.zone.paste_hint':
      'Strg+V / ⌘V unterstützt · Einzelne Datei startet Analyse automatisch',
    'queue.remove_aria': 'Entfernen',
    'queue.clear_all': 'Alle entfernen',
    'btn.cancel': 'Abbrechen',
    'status.cancelled': 'Analyse abgebrochen.',
  },
  fr: {
    'upload.zone.paste_hint': 'Ctrl+V / ⌘V pris en charge · Analyse auto pour un fichier unique',
    'queue.remove_aria': 'Retirer',
    'queue.clear_all': 'Tout effacer',
    'btn.cancel': 'Annuler',
    'status.cancelled': 'Analyse annulée.',
  },
  es: {
    'upload.zone.paste_hint': 'Admite Ctrl+V / ⌘V · Un solo archivo se analiza automáticamente',
    'queue.remove_aria': 'Quitar',
    'queue.clear_all': 'Limpiar todo',
    'btn.cancel': 'Cancelar',
    'status.cancelled': 'Análisis cancelado.',
  },
  'pt-BR': {
    'upload.zone.paste_hint': 'Suporta Ctrl+V / ⌘V · Arquivo único inicia análise automaticamente',
    'queue.remove_aria': 'Remover',
    'queue.clear_all': 'Limpar tudo',
    'btn.cancel': 'Cancelar',
    'status.cancelled': 'Análise cancelada.',
  },
};
for (const [lang, labels] of Object.entries(DETECTOR_QUEUE_CANCEL_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

// ─── Batch export, filter pills, and inline copy feedback labels ──
const BATCH_EXPORT_COPY_LABELS = {
  'zh-CN': {
    'share.copy_failed': '复制失败',
    'batch.export_csv': '导出 CSV',
    'batch.export_json': '导出 JSON',
    'batch.visible_count': '显示 {visible} / {total} 个文件',
    'batch.filter.label': '按结果筛选',
    'batch.filter.all': '全部',
    'batch.filter.ai': '检测到 AI',
    'batch.filter.none': '无信号',
    'batch.filter.high': '高置信度',
    'batch.filter.medium': '中置信度',
    'batch.filter.low': '低置信度',
    'batch.filter.error': '分析失败',
    'batch.filter.empty': '当前筛选条件下没有匹配的文件。',
    'batch.retry_failed': '重试失败项',
    'batch.retry_item': '重试',
    'status.choose_another_file': '更换文件',
    'receipt.copied': '已复制 ✓',
    'receipt.copy_failed': '复制失败',
  },
  'zh-TW': {
    'share.copy_failed': '複製失敗',
    'batch.export_csv': '匯出 CSV',
    'batch.export_json': '匯出 JSON',
    'batch.visible_count': '顯示 {visible} / {total} 個檔案',
    'batch.filter.label': '依結果篩選',
    'batch.filter.all': '全部',
    'batch.filter.ai': '偵測到 AI',
    'batch.filter.none': '無訊號',
    'batch.filter.high': '高可信度',
    'batch.filter.medium': '中可信度',
    'batch.filter.low': '低可信度',
    'batch.filter.error': '分析失敗',
    'batch.filter.empty': '目前篩選條件下沒有符合的檔案。',
    'batch.retry_failed': '重試失敗項目',
    'batch.retry_item': '重試',
    'status.choose_another_file': '更換檔案',
    'receipt.copied': '已複製 ✓',
    'receipt.copy_failed': '複製失敗',
  },
  en: {
    'share.copy_failed': 'Copy failed',
    'batch.export_csv': 'Export CSV',
    'batch.export_json': 'Export JSON',
    'batch.visible_count': 'Showing {visible} of {total} files',
    'batch.filter.label': 'Filter results',
    'batch.filter.all': 'All',
    'batch.filter.ai': 'AI detected',
    'batch.filter.none': 'No signals',
    'batch.filter.high': 'High',
    'batch.filter.medium': 'Medium',
    'batch.filter.low': 'Low',
    'batch.filter.error': 'Failed',
    'batch.filter.empty': 'No files match this filter.',
    'batch.retry_failed': 'Retry failed',
    'batch.retry_item': 'Retry',
    'status.choose_another_file': 'Choose another file',
    'receipt.copied': 'Copied ✓',
    'receipt.copy_failed': 'Copy failed',
  },
  ja: {
    'share.copy_failed': 'コピー失敗',
    'batch.export_csv': 'CSV をエクスポート',
    'batch.export_json': 'JSON をエクスポート',
    'batch.visible_count': '{total} 件中 {visible} 件を表示',
    'batch.filter.label': '結果を絞り込む',
    'batch.filter.all': 'すべて',
    'batch.filter.ai': 'AI 検出',
    'batch.filter.none': 'シグナルなし',
    'batch.filter.high': '高',
    'batch.filter.medium': '中',
    'batch.filter.low': '低',
    'batch.filter.error': '失敗',
    'batch.filter.empty': 'このフィルターに一致するファイルはありません。',
    'batch.retry_failed': '失敗を再試行',
    'batch.retry_item': '再試行',
    'status.choose_another_file': '別のファイルを選択',
    'receipt.copied': 'コピー済み ✓',
    'receipt.copy_failed': 'コピー失敗',
  },
  ko: {
    'share.copy_failed': '복사 실패',
    'batch.export_csv': 'CSV 내보내기',
    'batch.export_json': 'JSON 내보내기',
    'batch.visible_count': '전체 {total}개 중 {visible}개 표시',
    'batch.filter.label': '결과 필터',
    'batch.filter.all': '전체',
    'batch.filter.ai': 'AI 감지됨',
    'batch.filter.none': '신호 없음',
    'batch.filter.high': '높음',
    'batch.filter.medium': '중간',
    'batch.filter.low': '낮음',
    'batch.filter.error': '실패',
    'batch.filter.empty': '선택한 필터와 일치하는 파일이 없습니다.',
    'batch.retry_failed': '실패 항목 다시 시도',
    'batch.retry_item': '다시 시도',
    'status.choose_another_file': '다른 파일 선택',
    'receipt.copied': '복사됨 ✓',
    'receipt.copy_failed': '복사 실패',
  },
  de: {
    'share.copy_failed': 'Kopieren fehlgeschlagen',
    'batch.export_csv': 'CSV exportieren',
    'batch.export_json': 'JSON exportieren',
    'batch.visible_count': '{visible} von {total} Dateien angezeigt',
    'batch.filter.label': 'Ergebnisse filtern',
    'batch.filter.all': 'Alle',
    'batch.filter.ai': 'KI erkannt',
    'batch.filter.none': 'Keine Signale',
    'batch.filter.high': 'Hoch',
    'batch.filter.medium': 'Mittel',
    'batch.filter.low': 'Niedrig',
    'batch.filter.error': 'Fehlgeschlagen',
    'batch.filter.empty': 'Keine Dateien entsprechen diesem Filter.',
    'batch.retry_failed': 'Fehlgeschlagene wiederholen',
    'batch.retry_item': 'Erneut versuchen',
    'status.choose_another_file': 'Andere Datei wählen',
    'receipt.copied': 'Kopiert ✓',
    'receipt.copy_failed': 'Kopieren fehlgeschlagen',
  },
  fr: {
    'share.copy_failed': 'Échec de la copie',
    'batch.export_csv': 'Exporter en CSV',
    'batch.export_json': 'Exporter en JSON',
    'batch.visible_count': '{visible} sur {total} fichiers affichés',
    'batch.filter.label': 'Filtrer les résultats',
    'batch.filter.all': 'Tous',
    'batch.filter.ai': 'IA détectée',
    'batch.filter.none': 'Aucun signal',
    'batch.filter.high': 'Élevée',
    'batch.filter.medium': 'Moyenne',
    'batch.filter.low': 'Faible',
    'batch.filter.error': 'En échec',
    'batch.filter.empty': 'Aucun fichier ne correspond à ce filtre.',
    'batch.retry_failed': 'Réessayer les échecs',
    'batch.retry_item': 'Réessayer',
    'status.choose_another_file': 'Choisir un autre fichier',
    'receipt.copied': 'Copié ✓',
    'receipt.copy_failed': 'Échec de la copie',
  },
  es: {
    'share.copy_failed': 'Error al copiar',
    'batch.export_csv': 'Exportar CSV',
    'batch.export_json': 'Exportar JSON',
    'batch.visible_count': 'Mostrando {visible} de {total} archivos',
    'batch.filter.label': 'Filtrar resultados',
    'batch.filter.all': 'Todos',
    'batch.filter.ai': 'IA detectada',
    'batch.filter.none': 'Sin señales',
    'batch.filter.high': 'Alta',
    'batch.filter.medium': 'Media',
    'batch.filter.low': 'Baja',
    'batch.filter.error': 'Con error',
    'batch.filter.empty': 'Ningún archivo coincide con este filtro.',
    'batch.retry_failed': 'Reintentar fallidos',
    'batch.retry_item': 'Reintentar',
    'status.choose_another_file': 'Elegir otro archivo',
    'receipt.copied': 'Copiado ✓',
    'receipt.copy_failed': 'Error al copiar',
  },
  'pt-BR': {
    'share.copy_failed': 'Falha ao copiar',
    'batch.export_csv': 'Exportar CSV',
    'batch.export_json': 'Exportar JSON',
    'batch.visible_count': 'Mostrando {visible} de {total} arquivos',
    'batch.filter.label': 'Filtrar resultados',
    'batch.filter.all': 'Todos',
    'batch.filter.ai': 'IA detectada',
    'batch.filter.none': 'Sem sinais',
    'batch.filter.high': 'Alta',
    'batch.filter.medium': 'Média',
    'batch.filter.low': 'Baixa',
    'batch.filter.error': 'Com erro',
    'batch.filter.empty': 'Nenhum arquivo corresponde a este filtro.',
    'batch.retry_failed': 'Tentar falhas novamente',
    'batch.retry_item': 'Tentar novamente',
    'status.choose_another_file': 'Escolher outro arquivo',
    'receipt.copied': 'Copiado ✓',
    'receipt.copy_failed': 'Falha ao copiar',
  },
};
for (const [lang, labels] of Object.entries(BATCH_EXPORT_COPY_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

const HISTORY_AND_CONFIDENCE_LABELS = {
  'zh-CN': {
    'confidence.high': '高',
    'confidence.medium': '中',
    'confidence.low': '低',
    'confidence.none': '无',
    'history.save': '保存本地历史',
    'history.clear': '清空全部',
    'history.paused': '已暂停保存本地历史。新的检测结果不会写入此浏览器。',
    'history.delete': '删除',
    'history.delete_item': '删除 {name}',
    'history.just_now': '刚刚',
  },
  'zh-TW': {
    'confidence.high': '高',
    'confidence.medium': '中',
    'confidence.low': '低',
    'confidence.none': '無',
    'history.save': '保存本機歷史',
    'history.clear': '清空全部',
    'history.paused': '已暫停保存本機歷史。新的偵測結果不會寫入此瀏覽器。',
    'history.delete': '刪除',
    'history.delete_item': '刪除 {name}',
    'history.just_now': '剛剛',
  },
  en: {
    'confidence.high': 'HIGH',
    'confidence.medium': 'MEDIUM',
    'confidence.low': 'LOW',
    'confidence.none': 'NONE',
    'history.save': 'Save local history',
    'history.clear': 'Clear all',
    'history.paused':
      'Local history recording is paused. New detections will not be saved in this browser.',
    'history.delete': 'Delete',
    'history.delete_item': 'Delete {name}',
    'history.just_now': 'Just now',
  },
  ja: {
    'confidence.high': '高',
    'confidence.medium': '中',
    'confidence.low': '低',
    'confidence.none': 'なし',
    'history.save': 'ローカル履歴を保存',
    'history.clear': 'すべて消去',
    'history.paused':
      'ローカル履歴の保存を一時停止しています。新しい検出結果はこのブラウザに保存されません。',
    'history.delete': '削除',
    'history.delete_item': '{name}を削除',
    'history.just_now': 'たった今',
  },
  ko: {
    'confidence.high': '높음',
    'confidence.medium': '중간',
    'confidence.low': '낮음',
    'confidence.none': '없음',
    'history.save': '로컬 기록 저장',
    'history.clear': '모두 지우기',
    'history.paused':
      '로컬 기록 저장이 일시 중지되었습니다. 새 감지 결과는 이 브라우저에 저장되지 않습니다.',
    'history.delete': '삭제',
    'history.delete_item': '{name} 삭제',
    'history.just_now': '방금',
  },
  de: {
    'confidence.high': 'HOCH',
    'confidence.medium': 'MITTEL',
    'confidence.low': 'NIEDRIG',
    'confidence.none': 'KEINE',
    'history.save': 'Lokalen Verlauf speichern',
    'history.clear': 'Alle löschen',
    'history.paused':
      'Die lokale Verlaufsspeicherung ist pausiert. Neue Prüfungen werden nicht in diesem Browser gespeichert.',
    'history.delete': 'Löschen',
    'history.delete_item': '{name} löschen',
    'history.just_now': 'Gerade eben',
  },
  fr: {
    'confidence.high': 'ÉLEVÉE',
    'confidence.medium': 'MOYENNE',
    'confidence.low': 'FAIBLE',
    'confidence.none': 'AUCUNE',
    'history.save': 'Enregistrer l’historique local',
    'history.clear': 'Tout effacer',
    'history.paused':
      'L’enregistrement de l’historique local est en pause. Les nouvelles détections ne seront pas enregistrées dans ce navigateur.',
    'history.delete': 'Supprimer',
    'history.delete_item': 'Supprimer {name}',
    'history.just_now': 'À l’instant',
  },
  es: {
    'confidence.high': 'ALTA',
    'confidence.medium': 'MEDIA',
    'confidence.low': 'BAJA',
    'confidence.none': 'NINGUNA',
    'history.save': 'Guardar historial local',
    'history.clear': 'Borrar todo',
    'history.paused':
      'El guardado del historial local está en pausa. Las nuevas detecciones no se guardarán en este navegador.',
    'history.delete': 'Eliminar',
    'history.delete_item': 'Eliminar {name}',
    'history.just_now': 'Ahora mismo',
  },
  'pt-BR': {
    'confidence.high': 'ALTA',
    'confidence.medium': 'MÉDIA',
    'confidence.low': 'BAIXA',
    'confidence.none': 'NENHUMA',
    'history.save': 'Salvar histórico local',
    'history.clear': 'Limpar tudo',
    'history.paused':
      'O salvamento do histórico local está pausado. Novas detecções não serão salvas neste navegador.',
    'history.delete': 'Excluir',
    'history.delete_item': 'Excluir {name}',
    'history.just_now': 'Agora mesmo',
  },
};
for (const [lang, labels] of Object.entries(HISTORY_AND_CONFIDENCE_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

const LIVE_STATUS_LABELS = {
  'zh-CN': {
    'history.recalled': '已重新加载历史记录：{name}',
    'history.deleted': '已从历史记录删除：{name}',
    'history.cleared': '已清空全部检测历史。',
    'history.enabled_status': '已开启本地历史记录。',
    'history.paused_status': '已暂停本地历史记录。',
  },
  'zh-TW': {
    'history.recalled': '已重新載入歷史記錄：{name}',
    'history.deleted': '已從歷史記錄刪除：{name}',
    'history.cleared': '已清空全部檢測歷史。',
    'history.enabled_status': '已開啟本機歷史記錄。',
    'history.paused_status': '已暫停本機歷史記錄。',
  },
  en: {
    'history.recalled': 'Loaded report for {name}.',
    'history.deleted': 'Deleted {name} from history.',
    'history.cleared': 'Cleared all detection history.',
    'history.enabled_status': 'Local history recording enabled.',
    'history.paused_status': 'Local history recording paused.',
  },
  ja: {
    'history.recalled': '{name} の履歴レポートを読み込みました。',
    'history.deleted': '{name} を履歴から削除しました。',
    'history.cleared': 'すべての検出履歴を消去しました。',
    'history.enabled_status': 'ローカル履歴の保存を有効にしました。',
    'history.paused_status': 'ローカル履歴の保存を一時停止しました。',
  },
  ko: {
    'history.recalled': '{name} 기록 리포트를 불러왔습니다.',
    'history.deleted': '기록에서 {name} 항목을 삭제했습니다.',
    'history.cleared': '모든 감지 기록을 지웠습니다.',
    'history.enabled_status': '로컬 기록 저장을 켰습니다.',
    'history.paused_status': '로컬 기록 저장을 일시 중지했습니다.',
  },
  de: {
    'history.recalled': 'Bericht für {name} geladen.',
    'history.deleted': '{name} aus dem Verlauf gelöscht.',
    'history.cleared': 'Gesamten Prüfverlauf gelöscht.',
    'history.enabled_status': 'Lokale Verlaufsspeicherung aktiviert.',
    'history.paused_status': 'Lokale Verlaufsspeicherung pausiert.',
  },
  fr: {
    'history.recalled': 'Rapport chargé pour {name}.',
    'history.deleted': '{name} supprimé de l’historique.',
    'history.cleared': 'Tout l’historique de détection a été effacé.',
    'history.enabled_status': 'Enregistrement de l’historique local activé.',
    'history.paused_status': 'Enregistrement de l’historique local mis en pause.',
  },
  es: {
    'history.recalled': 'Informe cargado para {name}.',
    'history.deleted': 'Se eliminó {name} del historial.',
    'history.cleared': 'Se borró todo el historial de detecciones.',
    'history.enabled_status': 'Guardado del historial local activado.',
    'history.paused_status': 'Guardado del historial local en pausa.',
  },
  'pt-BR': {
    'history.recalled': 'Relatório carregado para {name}.',
    'history.deleted': '{name} excluído do histórico.',
    'history.cleared': 'Todo o histórico de detecções foi limpo.',
    'history.enabled_status': 'Salvamento do histórico local ativado.',
    'history.paused_status': 'Salvamento do histórico local pausado.',
  },
};
for (const [lang, labels] of Object.entries(LIVE_STATUS_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

const URL_AND_PREVIEW_LABELS = {
  'zh-CN': {
    'upload.url.label': '或输入公开图片/视频链接（仅浏览器本地获取）',
    'upload.url.placeholder': '粘贴 https:// 图片或视频直链…',
    'upload.url.aria': '输入 https:// 图片或视频链接',
    'upload.url.button': '加载链接',
    'upload.url.loading': '加载中…',
    'status.url_fetching': '正在浏览器本地获取远程媒体…',
    'status.url_invalid': '请输入有效的 https:// 图片或视频链接。',
    'status.url_https_only': '出于隐私与安全考虑，仅支持 https:// 链接。',
    'status.url_cors_blocked':
      '目标网站禁止浏览器跨域直读（分析全程保持本地，不经服务器代理）。请点击链接打开媒体，复制或保存后粘贴/拖入此处。',
    'status.url_open_link': '打开媒体链接 ↗',
    'status.url_http_error': '无法获取该链接（服务器返回错误状态）。',
    'status.url_unsupported': '该链接返回的不是受支持的图片或视频格式（请使用直链而非网页地址）。',
    'status.url_too_large': '远程媒体超出浏览器本地读取大小限制，请下载后本地选择。',
    'status.url_timeout': '远程链接请求超时（超过 25 秒），请重试或下载后本地选择。',
    'status.url_cancelled': '已取消链接加载。',
    'preview.label': '媒体预览',
  },
  'zh-TW': {
    'upload.url.label': '或輸入公開圖片/影片連結（僅瀏覽器本機取得）',
    'upload.url.placeholder': '貼上 https:// 圖片或影片直連…',
    'upload.url.aria': '輸入 https:// 圖片或影片連結',
    'upload.url.button': '載入連結',
    'upload.url.loading': '載入中…',
    'status.url_fetching': '正在瀏覽器本機取得遠端媒體…',
    'status.url_invalid': '請輸入有效的 https:// 圖片或影片連結。',
    'status.url_https_only': '出於隱私與安全考量，僅支援 https:// 連結。',
    'status.url_cors_blocked':
      '目標網站禁止瀏覽器跨網域直接讀取（分析全程保持本機，不經伺服器代理）。請點擊連結開啟媒體，複製或儲存後貼上/拖入此處。',
    'status.url_open_link': '開啟媒體連結 ↗',
    'status.url_http_error': '無法取得該連結（伺服器回傳錯誤狀態）。',
    'status.url_unsupported': '該連結回傳的不是支援的圖片或影片格式（請使用直連而非網頁位址）。',
    'status.url_too_large': '遠端媒體超出瀏覽器本機讀取大小限制，請下載後本機選取。',
    'status.url_timeout': '遠端連結請求逾時（超過 25 秒），請重試或下載後本機選取。',
    'status.url_cancelled': '已取消連結載入。',
    'preview.label': '媒體預覽',
  },
  en: {
    'upload.url.label': 'Or load a public image/video URL (fetched locally in your browser)',
    'upload.url.placeholder': 'Paste an https:// image or video URL…',
    'upload.url.aria': 'Enter an https:// image or video URL',
    'upload.url.button': 'Load URL',
    'upload.url.loading': 'Loading…',
    'status.url_fetching': 'Fetching remote media directly in your browser…',
    'status.url_invalid': 'Please enter a valid https:// image or video URL.',
    'status.url_https_only': 'Only https:// URLs are supported for local browser fetching.',
    'status.url_cors_blocked':
      'The remote host blocks direct browser access (analysis stays 100% local with no server proxy). Open the link, copy or save the media, then paste or drop it here.',
    'status.url_open_link': 'Open media URL ↗',
    'status.url_http_error': 'Could not fetch this URL (the remote server returned an error).',
    'status.url_unsupported':
      'This URL did not return a supported image or video file (use a direct media URL, not a web page).',
    'status.url_too_large':
      'This remote media exceeds the browser fetch size limit. Save it locally and select the file instead.',
    'status.url_timeout':
      'Fetching this URL timed out after 25 seconds. Retry the link or download the file locally.',
    'status.url_cancelled': 'URL fetch cancelled.',
    'preview.label': 'Media preview',
  },
  ja: {
    'upload.url.label': 'または公開画像/動画 URL を読み込み（ブラウザ内で直接取得）',
    'upload.url.placeholder': 'https:// の画像または動画 URL を貼り付け…',
    'upload.url.aria': 'https:// の画像または動画 URL を入力',
    'upload.url.button': 'URL を読込',
    'upload.url.loading': '読込中…',
    'status.url_fetching': 'ブラウザ内でリモートメディアを直接取得中…',
    'status.url_invalid': '有効な https:// の画像または動画 URL を入力してください。',
    'status.url_https_only': 'プライバシーと安全のため https:// URL のみ対応しています。',
    'status.url_cors_blocked':
      'リモートホストがブラウザからの直接取得をブロックしています（分析を完全にローカルに保つためサーバー経由では取得しません）。リンクを開いてコピーまたは保存し、ここに貼り付けるかドロップしてください。',
    'status.url_open_link': 'メディアを開く ↗',
    'status.url_http_error': 'この URL を取得できませんでした（サーバーがエラーを返しました）。',
    'status.url_unsupported':
      'この URL は対応する画像/動画ファイルではありません（ウェブページではなく直リンクを指定してください）。',
    'status.url_too_large':
      'リモートファイルがブラウザ取得の上限サイズを超えています。保存してからローカルファイルを選択してください。',
    'status.url_timeout':
      'URL の取得が 25 秒でタイムアウトしました。再試行するか、ファイルを保存してローカルから選択してください。',
    'status.url_cancelled': 'URL の取得をキャンセルしました。',
    'preview.label': 'メディアプレビュー',
  },
  ko: {
    'upload.url.label': '또는 공개 이미지/비디오 URL 불러오기 (브라우저에서 로컬로 직접 가져옴)',
    'upload.url.placeholder': 'https:// 이미지 또는 비디오 URL 붙여넣기…',
    'upload.url.aria': 'https:// 이미지 또는 비디오 URL 입력',
    'upload.url.button': 'URL 불러오기',
    'upload.url.loading': '불러오는 중…',
    'status.url_fetching': '브라우저에서 원격 미디어를 직접 가져오는 중…',
    'status.url_invalid': '유효한 https:// 이미지 또는 비디오 URL을 입력하세요.',
    'status.url_https_only': '개인정보 보호와 보안을 위해 https:// URL만 지원합니다.',
    'status.url_cors_blocked':
      '원격 호스트가 브라우저의 직접 접근을 차단했습니다(분석을 100% 로컬로 유지하기 위해 서버 프록시를 사용하지 않습니다). 링크를 열어 미디어를 복사하거나 저장한 뒤 여기에 붙여넣거나 드롭하세요.',
    'status.url_open_link': '미디어 링크 열기 ↗',
    'status.url_http_error': '이 URL을 가져올 수 없습니다(원격 서버 오류).',
    'status.url_unsupported':
      '지원되는 이미지 또는 비디오 파일이 아닙니다(웹페이지가 아닌 직접 미디어 URL을 사용하세요).',
    'status.url_too_large':
      '원격 미디어가 브라우저 가져오기 크기 제한을 초과합니다. 로컬에 저장한 후 파일을 선택하세요.',
    'status.url_timeout':
      'URL 가져오기가 25초 후 시간 초과되었습니다. 다시 시도하거나 파일을 로컬에 저장해 선택하세요.',
    'status.url_cancelled': 'URL 가져오기가 취소되었습니다.',
    'preview.label': '미디어 미리보기',
  },
  de: {
    'upload.url.label': 'Oder öffentliche Bild-/Video-URL laden (direkt lokal im Browser)',
    'upload.url.placeholder': 'https:// Bild- oder Video-URL einfügen…',
    'upload.url.aria': 'https:// Bild- oder Video-URL eingeben',
    'upload.url.button': 'URL laden',
    'upload.url.loading': 'Lädt…',
    'status.url_fetching': 'Medien-URL wird direkt lokal im Browser abgerufen…',
    'status.url_invalid': 'Bitte eine gültige https:// Bild- oder Video-URL eingeben.',
    'status.url_https_only':
      'Aus Datenschutz- und Sicherheitsgründen werden nur https://-URLs unterstützt.',
    'status.url_cors_blocked':
      'Der Zielserver blockiert den direkten Browser-Zugriff (die Analyse bleibt zu 100 % lokal ohne Server-Proxy). Öffne den Link, kopiere oder speichere die Datei und füge sie hier ein.',
    'status.url_open_link': 'Medien-URL öffnen ↗',
    'status.url_http_error': 'Diese URL konnte nicht geladen werden (Serverfehler).',
    'status.url_unsupported':
      'Diese URL liefert kein unterstütztes Bild- oder Videoformat (bitte eine direkte Datei-URL verwenden).',
    'status.url_too_large':
      'Die Datei überschreitet das Größenlimit für den Browser-Abruf. Bitte lokal speichern und auswählen.',
    'status.url_timeout':
      'Zeitüberschreitung beim Abrufen der URL nach 25 Sekunden. Bitte erneut versuchen oder die Datei lokal speichern.',
    'status.url_cancelled': 'URL-Abruf abgebrochen.',
    'preview.label': 'Medienvorschau',
  },
  fr: {
    'upload.url.label': 'Ou charger une URL image/vidéo publique (récupérée localement)',
    'upload.url.placeholder': 'Coller une URL image ou vidéo https://…',
    'upload.url.aria': 'Saisir une URL image ou vidéo https://',
    'upload.url.button': 'Charger l’URL',
    'upload.url.loading': 'Chargement…',
    'status.url_fetching': 'Récupération directe du média dans votre navigateur…',
    'status.url_invalid': 'Veuillez saisir une URL image ou vidéo https:// valide.',
    'status.url_https_only': 'Seules les URL https:// sont prises en charge.',
    'status.url_cors_blocked':
      'L’hôte distant bloque l’accès direct du navigateur (l’analyse reste 100 % locale sans proxy serveur). Ouvrez le lien, copiez ou enregistrez le média, puis collez-le ou déposez-le ici.',
    'status.url_open_link': 'Ouvrir le média ↗',
    'status.url_http_error': 'Impossible de récupérer cette URL (erreur du serveur distant).',
    'status.url_unsupported':
      'Cette URL ne renvoie pas un fichier image ou vidéo pris en charge (utilisez un lien direct).',
    'status.url_too_large':
      'Ce média distant dépasse la taille maximale autorisée. Enregistrez-le localement puis sélectionnez-le.',
    'status.url_timeout':
      'Le chargement de cette URL a expiré après 25 secondes. Réessayez ou enregistrez le fichier localement.',
    'status.url_cancelled': 'Chargement de l’URL annulé.',
    'preview.label': 'Aperçu du média',
  },
  es: {
    'upload.url.label': 'O cargar una URL pública de imagen/video (descarga local en el navegador)',
    'upload.url.placeholder': 'Pega una URL https:// de imagen o video…',
    'upload.url.aria': 'Introduce una URL https:// de imagen o video',
    'upload.url.button': 'Cargar URL',
    'upload.url.loading': 'Cargando…',
    'status.url_fetching': 'Obteniendo el archivo directamente en tu navegador…',
    'status.url_invalid': 'Introduce una URL https:// válida de imagen o video.',
    'status.url_https_only':
      'Solo se admiten enlaces https:// para mantener el análisis seguro y local.',
    'status.url_cors_blocked':
      'El servidor remoto bloquea el acceso directo del navegador (el análisis permanece 100 % local sin proxy). Abre el enlace, copia o guarda el archivo y pégalo o arrástralo aquí.',
    'status.url_open_link': 'Abrir enlace multimedia ↗',
    'status.url_http_error': 'No se pudo obtener esta URL (el servidor devolvió un error).',
    'status.url_unsupported':
      'Esta URL no devuelve una imagen o video compatible (usa un enlace directo al archivo).',
    'status.url_too_large':
      'El archivo remoto supera el límite de tamaño del navegador. Guárdalo localmente y selecciónalo.',
    'status.url_timeout':
      'La descarga de esta URL superó el tiempo límite de 25 segundos. Reintenta o guarda el archivo localmente.',
    'status.url_cancelled': 'Descarga de URL cancelada.',
    'preview.label': 'Vista previa',
  },
  'pt-BR': {
    'upload.url.label': 'Ou carregar uma URL pública de imagem/vídeo (busca local no navegador)',
    'upload.url.placeholder': 'Cole uma URL https:// de imagem ou vídeo…',
    'upload.url.aria': 'Digite uma URL https:// de imagem ou vídeo',
    'upload.url.button': 'Carregar URL',
    'upload.url.loading': 'Carregando…',
    'status.url_fetching': 'Buscando mídia remota diretamente no seu navegador…',
    'status.url_invalid': 'Digite uma URL https:// válida de imagem ou vídeo.',
    'status.url_https_only': 'Apenas URLs https:// são suportadas para busca local no navegador.',
    'status.url_cors_blocked':
      'O servidor remoto bloqueia acesso direto do navegador (a análise permanece 100% local, sem proxy). Abra o link, copie ou salve a mídia e cole ou arraste aqui.',
    'status.url_open_link': 'Abrir URL da mídia ↗',
    'status.url_http_error': 'Não foi possível buscar esta URL (erro no servidor remoto).',
    'status.url_unsupported':
      'Esta URL não retornou uma imagem ou vídeo suportado (use um link direto para o arquivo).',
    'status.url_too_large':
      'A mídia remota excede o limite de tamanho do navegador. Salve localmente e selecione o arquivo.',
    'status.url_timeout':
      'O carregamento desta URL excedeu o tempo limite de 25 segundos. Tente novamente ou salve o arquivo localmente.',
    'status.url_cancelled': 'Carregamento da URL cancelado.',
    'preview.label': 'Pré-visualização',
  },
};
for (const [lang, labels] of Object.entries(URL_AND_PREVIEW_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

// ─── C2PA provenance tree & action timeline labels (all 9 locales) ────
const C2PA_PROVENANCE_LABELS = {
  'zh-CN': {
    'c2pa.prov.title': 'C2PA 来源凭证与编辑链路',
    'c2pa.prov.signer': '签发者与信任状态',
    'c2pa.prov.tree': '来源树与素材链',
    'c2pa.prov.timeline': '编辑与动作时间线',
    'c2pa.prov.issuer': '签发机构',
    'c2pa.prov.common_name': '签名证书主体',
    'c2pa.prov.signed_at': '签名时间',
    'c2pa.prov.algorithm': '签名算法',
    'c2pa.prov.generator': '生成工具',
    'c2pa.prov.format': '格式',
    'c2pa.prov.source_type': '数字来源类型',
    'c2pa.prov.software_agent': '执行软件 / 模型',
    'c2pa.prov.parameters': '参数',
    'c2pa.prov.validation': '校验记录',
    'c2pa.prov.active_manifest': '当前清单',
    'c2pa.prov.no_manifest': '该素材未内嵌 C2PA 清单',
    'c2pa.prov.cycle': '检测到循环引用，已停止展开',
    'c2pa.prov.truncated': '已达到嵌套深度上限，后续素材已截断',
    'c2pa.prov.actions_count': '条动作',
    'c2pa.prov.ingredients_count': '个素材',
    'c2pa.prov.trust.trusted': '数字签名有效，且签发者在信任列表内。',
    'c2pa.prov.trust.valid':
      '数字签名与文件内容一致，但浏览器引擎没有内置信任列表，无法确认签发者身份。',
    'c2pa.prov.trust.expired':
      '数字签名与文件内容一致，但签名证书已过期，无法确认签名时证书是否有效。',
    'c2pa.prov.trust.invalid': '签名或内容哈希校验未通过，无法信任该来源声明。',
    'c2pa.prov.trust.unsigned': '未发现可验证的 C2PA 数字签名。',
    'c2pa.prov.status.trusted': '受信任',
    'c2pa.prov.status.valid': '签名有效',
    'c2pa.prov.status.expired': '证书已过期',
    'c2pa.prov.status.invalid': '校验失败',
    'c2pa.prov.status.unknown': '未验证',
    'c2pa.prov.rel.parentOf': '父素材',
    'c2pa.prov.rel.componentOf': '组成素材',
    'c2pa.prov.rel.inputTo': '输入素材',
    'c2pa.action.c2pa.created': '创建 / 生成',
    'c2pa.action.c2pa.edited': '编辑',
    'c2pa.action.c2pa.opened': '打开已有素材',
    'c2pa.action.c2pa.placed': '置入素材',
    'c2pa.action.c2pa.cropped': '裁剪',
    'c2pa.action.c2pa.resized': '调整尺寸',
    'c2pa.action.c2pa.converted': '格式转换',
    'c2pa.action.c2pa.color_adjustments': '色彩调整',
    'c2pa.action.c2pa.filtered': '滤镜处理',
    'c2pa.action.c2pa.drawing': '绘制 / 涂鸦',
    'c2pa.action.c2pa.published': '发布',
    'c2pa.action.c2pa.repackaged': '重新封装',
    'c2pa.action.c2pa.transcoded': '转码',
    'c2pa.action.c2pa.watermarked': '添加水印',
    'c2pa.action.c2pa.unknown': '未知编辑动作',
    'c2pa.source.trainedAlgorithmicMedia': 'AI 生成媒体（trainedAlgorithmicMedia）',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': '含 AI 生成元素的合成媒体',
    'c2pa.source.algorithmicMedia': '算法生成媒体',
    'c2pa.source.digitalCapture': '数码相机实拍',
    'c2pa.source.compositeCapture': '多张实拍合成',
    'c2pa.source.digitalArt': '人工数字艺术创作',
    'c2pa.source.humanEdits': '人工编辑',
    'c2pa.source.compositeSynthetic': '合成虚拟媒体',
  },
  'zh-TW': {
    'c2pa.prov.title': 'C2PA 來源憑證與編輯鏈路',
    'c2pa.prov.signer': '簽署者與信任狀態',
    'c2pa.prov.tree': '來源樹與素材鏈',
    'c2pa.prov.timeline': '編輯與動作時間軸',
    'c2pa.prov.issuer': '簽發機構',
    'c2pa.prov.common_name': '簽章憑證主體',
    'c2pa.prov.signed_at': '簽署時間',
    'c2pa.prov.algorithm': '簽章演算法',
    'c2pa.prov.generator': '生成工具',
    'c2pa.prov.format': '格式',
    'c2pa.prov.source_type': '數位來源類型',
    'c2pa.prov.software_agent': '執行軟體 / 模型',
    'c2pa.prov.parameters': '參數',
    'c2pa.prov.validation': '驗證紀錄',
    'c2pa.prov.active_manifest': '目前清單',
    'c2pa.prov.no_manifest': '此素材未內嵌 C2PA 清單',
    'c2pa.prov.cycle': '偵測到循環參照，已停止展開',
    'c2pa.prov.truncated': '已達巢狀深度上限，後續素材已截斷',
    'c2pa.prov.actions_count': '項動作',
    'c2pa.prov.ingredients_count': '個素材',
    'c2pa.prov.trust.trusted': '數位簽章有效，且簽署者在信任清單內。',
    'c2pa.prov.trust.valid':
      '數位簽章與檔案內容一致，但瀏覽器引擎沒有內建信任清單，無法確認簽署者身分。',
    'c2pa.prov.trust.expired':
      '數位簽章與檔案內容一致，但簽章憑證已過期，無法確認簽署時憑證是否有效。',
    'c2pa.prov.trust.invalid': '簽章或內容雜湊驗證失敗，無法信任此來源聲明。',
    'c2pa.prov.trust.unsigned': '未發現可驗證的 C2PA 數位簽章。',
    'c2pa.prov.status.trusted': '受信任',
    'c2pa.prov.status.valid': '簽章有效',
    'c2pa.prov.status.expired': '憑證已過期',
    'c2pa.prov.status.invalid': '驗證失敗',
    'c2pa.prov.status.unknown': '未驗證',
    'c2pa.prov.rel.parentOf': '父素材',
    'c2pa.prov.rel.componentOf': '組成素材',
    'c2pa.prov.rel.inputTo': '輸入素材',
    'c2pa.action.c2pa.created': '建立 / 生成',
    'c2pa.action.c2pa.edited': '編輯',
    'c2pa.action.c2pa.opened': '開啟既有素材',
    'c2pa.action.c2pa.placed': '置入素材',
    'c2pa.action.c2pa.cropped': '裁切',
    'c2pa.action.c2pa.resized': '調整尺寸',
    'c2pa.action.c2pa.converted': '格式轉換',
    'c2pa.action.c2pa.color_adjustments': '色彩調整',
    'c2pa.action.c2pa.filtered': '濾鏡處理',
    'c2pa.action.c2pa.drawing': '繪製',
    'c2pa.action.c2pa.published': '發佈',
    'c2pa.action.c2pa.repackaged': '重新封裝',
    'c2pa.action.c2pa.transcoded': '轉碼',
    'c2pa.action.c2pa.watermarked': '加入浮水印',
    'c2pa.action.c2pa.unknown': '未知編輯動作',
    'c2pa.source.trainedAlgorithmicMedia': 'AI 生成媒體（trainedAlgorithmicMedia）',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': '含 AI 生成元素的合成媒體',
    'c2pa.source.algorithmicMedia': '演算法生成媒體',
    'c2pa.source.digitalCapture': '數位相機實拍',
    'c2pa.source.compositeCapture': '多張實拍合成',
    'c2pa.source.digitalArt': '人工數位藝術創作',
    'c2pa.source.humanEdits': '人工編輯',
    'c2pa.source.compositeSynthetic': '合成虛擬媒體',
  },
  en: {
    'c2pa.prov.title': 'C2PA Provenance & Edit History',
    'c2pa.prov.signer': 'Signer & Trust',
    'c2pa.prov.tree': 'Provenance Tree',
    'c2pa.prov.timeline': 'Edit & Action Timeline',
    'c2pa.prov.issuer': 'Issuer',
    'c2pa.prov.common_name': 'Signer',
    'c2pa.prov.signed_at': 'Signed at',
    'c2pa.prov.algorithm': 'Algorithm',
    'c2pa.prov.generator': 'Generator',
    'c2pa.prov.format': 'Format',
    'c2pa.prov.source_type': 'Digital source type',
    'c2pa.prov.software_agent': 'Software agent',
    'c2pa.prov.parameters': 'Parameters',
    'c2pa.prov.validation': 'Validation',
    'c2pa.prov.active_manifest': 'Active manifest',
    'c2pa.prov.no_manifest': 'No embedded C2PA manifest',
    'c2pa.prov.cycle': 'Cycle detected — traversal stopped',
    'c2pa.prov.truncated': 'Nested ingredients truncated at depth limit',
    'c2pa.prov.actions_count': 'actions',
    'c2pa.prov.ingredients_count': 'ingredients',
    'c2pa.prov.trust.trusted':
      'Cryptographic signature is valid and the signer is in the trust list.',
    'c2pa.prov.trust.valid':
      'Cryptographic signature matches the file content, but the browser engine ships no trust list to confirm signer identity.',
    'c2pa.prov.trust.expired':
      'Signature matches the file content, but the signing certificate has expired and cannot be confirmed as valid at signing time.',
    'c2pa.prov.trust.invalid':
      'Signature or content hash validation failed; claims cannot be verified.',
    'c2pa.prov.trust.unsigned': 'No verifiable C2PA cryptographic signature found.',
    'c2pa.prov.status.trusted': 'Trusted',
    'c2pa.prov.status.valid': 'Valid',
    'c2pa.prov.status.expired': 'Expired',
    'c2pa.prov.status.invalid': 'Invalid',
    'c2pa.prov.status.unknown': 'Unverified',
    'c2pa.prov.rel.parentOf': 'Parent of',
    'c2pa.prov.rel.componentOf': 'Component of',
    'c2pa.prov.rel.inputTo': 'Input to',
    'c2pa.action.c2pa.created': 'Created',
    'c2pa.action.c2pa.edited': 'Edited',
    'c2pa.action.c2pa.opened': 'Opened',
    'c2pa.action.c2pa.placed': 'Placed',
    'c2pa.action.c2pa.cropped': 'Cropped',
    'c2pa.action.c2pa.resized': 'Resized',
    'c2pa.action.c2pa.converted': 'Converted',
    'c2pa.action.c2pa.color_adjustments': 'Color adjustments',
    'c2pa.action.c2pa.filtered': 'Filtered',
    'c2pa.action.c2pa.drawing': 'Drawing / painting',
    'c2pa.action.c2pa.published': 'Published',
    'c2pa.action.c2pa.repackaged': 'Repackaged',
    'c2pa.action.c2pa.transcoded': 'Transcoded',
    'c2pa.action.c2pa.watermarked': 'Watermarked',
    'c2pa.action.c2pa.unknown': 'Unknown edit',
    'c2pa.source.trainedAlgorithmicMedia': 'AI-generated (trained algorithmic media)',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': 'Composite with AI-generated elements',
    'c2pa.source.algorithmicMedia': 'Algorithmically generated media',
    'c2pa.source.digitalCapture': 'Digital camera capture',
    'c2pa.source.compositeCapture': 'Composite of real captures',
    'c2pa.source.digitalArt': 'Human-created digital art',
    'c2pa.source.humanEdits': 'Human edits',
    'c2pa.source.compositeSynthetic': 'Composite synthetic media',
  },
  ja: {
    'c2pa.prov.title': 'C2PA 来歴ツリーと編集履歴',
    'c2pa.prov.signer': '署名者と信頼状態',
    'c2pa.prov.tree': '来歴ツリー（素材チェーン）',
    'c2pa.prov.timeline': '編集・アクションタイムライン',
    'c2pa.prov.issuer': '発行元',
    'c2pa.prov.common_name': '署名者名',
    'c2pa.prov.signed_at': '署名日時',
    'c2pa.prov.algorithm': '署名アルゴリズム',
    'c2pa.prov.generator': '生成ツール',
    'c2pa.prov.format': '形式',
    'c2pa.prov.source_type': 'デジタルソース種別',
    'c2pa.prov.software_agent': 'ソフトウェア / モデル',
    'c2pa.prov.parameters': 'パラメータ',
    'c2pa.prov.validation': '検証結果',
    'c2pa.prov.active_manifest': '現在のマニフェスト',
    'c2pa.prov.no_manifest': '埋め込み C2PA マニフェストなし',
    'c2pa.prov.cycle': '循環参照を検出したため展開を停止しました',
    'c2pa.prov.truncated': '階層の深さ上限に達したため省略されました',
    'c2pa.prov.actions_count': '件のアクション',
    'c2pa.prov.ingredients_count': '件の素材',
    'c2pa.prov.trust.trusted': '暗号署名は有効で、署名者は信頼リストに登録されています。',
    'c2pa.prov.trust.valid':
      '暗号署名はファイル内容と一致していますが、ブラウザ版には信頼リストがないため署名者の身元は確認できません。',
    'c2pa.prov.trust.expired':
      '署名はファイル内容と一致していますが、署名証明書の有効期限が切れています。',
    'c2pa.prov.trust.invalid': '署名またはハッシュの検証に失敗したため、記載内容を信頼できません。',
    'c2pa.prov.trust.unsigned': '検証可能な C2PA 暗号署名は見つかりませんでした。',
    'c2pa.prov.status.trusted': '信頼済み',
    'c2pa.prov.status.valid': '署名有効',
    'c2pa.prov.status.expired': '期限切れ',
    'c2pa.prov.status.invalid': '検証失敗',
    'c2pa.prov.status.unknown': '未検証',
    'c2pa.prov.rel.parentOf': '親素材',
    'c2pa.prov.rel.componentOf': '構成素材',
    'c2pa.prov.rel.inputTo': '入力素材',
    'c2pa.action.c2pa.created': '作成・生成',
    'c2pa.action.c2pa.edited': '編集',
    'c2pa.action.c2pa.opened': '開く',
    'c2pa.action.c2pa.placed': '配置',
    'c2pa.action.c2pa.cropped': 'トリミング',
    'c2pa.action.c2pa.resized': 'リサイズ',
    'c2pa.action.c2pa.converted': '形式変換',
    'c2pa.action.c2pa.color_adjustments': '色調補正',
    'c2pa.action.c2pa.filtered': 'フィルター適用',
    'c2pa.action.c2pa.drawing': '描画',
    'c2pa.action.c2pa.published': '公開',
    'c2pa.action.c2pa.repackaged': '再パッケージ',
    'c2pa.action.c2pa.transcoded': 'トランスコード',
    'c2pa.action.c2pa.watermarked': '透かし追加',
    'c2pa.action.c2pa.unknown': '不明な編集',
    'c2pa.source.trainedAlgorithmicMedia': 'AI生成メディア（trainedAlgorithmicMedia）',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': 'AI生成要素を含む合成メディア',
    'c2pa.source.algorithmicMedia': 'アルゴリズム生成メディア',
    'c2pa.source.digitalCapture': 'デジタルカメラ撮影',
    'c2pa.source.compositeCapture': '実写の合成',
    'c2pa.source.digitalArt': '人間によるデジタルアート',
    'c2pa.source.humanEdits': '人間による編集',
    'c2pa.source.compositeSynthetic': '合成メディア',
  },
  ko: {
    'c2pa.prov.title': 'C2PA 출처 트리 및 편집 기록',
    'c2pa.prov.signer': '서명자 및 신뢰 상태',
    'c2pa.prov.tree': '출처 트리(원본 소재 체인)',
    'c2pa.prov.timeline': '편집 및 작업 타임라인',
    'c2pa.prov.issuer': '발급 기관',
    'c2pa.prov.common_name': '서명자',
    'c2pa.prov.signed_at': '서명 시각',
    'c2pa.prov.algorithm': '서명 알고리즘',
    'c2pa.prov.generator': '생성 도구',
    'c2pa.prov.format': '형식',
    'c2pa.prov.source_type': '디지털 소스 유형',
    'c2pa.prov.software_agent': '소프트웨어 / 모델',
    'c2pa.prov.parameters': '매개변수',
    'c2pa.prov.validation': '검증 상태',
    'c2pa.prov.active_manifest': '현재 매니페스트',
    'c2pa.prov.no_manifest': '내장된 C2PA 매니페스트 없음',
    'c2pa.prov.cycle': '순환 참조가 감지되어 탐색을 중단했습니다',
    'c2pa.prov.truncated': '최대 중첩 깊이에 도달해 하위 소재를 생략했습니다',
    'c2pa.prov.actions_count': '개 작업',
    'c2pa.prov.ingredients_count': '개 소재',
    'c2pa.prov.trust.trusted': '암호화 서명이 유효하며 서명자가 신뢰 목록에 포함되어 있습니다.',
    'c2pa.prov.trust.valid':
      '암호화 서명이 파일 내용과 일치하지만, 브라우저 엔진에 신뢰 목록이 없어 서명자 신원은 확인할 수 없습니다.',
    'c2pa.prov.trust.expired':
      '서명이 파일 내용과 일치하지만 서명 인증서가 만료되어 서명 시점의 유효성을 확인할 수 없습니다.',
    'c2pa.prov.trust.invalid': '서명 또는 해시 검증에 실패해 출처 선언을 신뢰할 수 없습니다.',
    'c2pa.prov.trust.unsigned': '검증 가능한 C2PA 암호화 서명을 찾지 못했습니다.',
    'c2pa.prov.status.trusted': '신뢰됨',
    'c2pa.prov.status.valid': '서명 유효',
    'c2pa.prov.status.expired': '인증서 만료',
    'c2pa.prov.status.invalid': '검증 실패',
    'c2pa.prov.status.unknown': '미검증',
    'c2pa.prov.rel.parentOf': '상위 원본',
    'c2pa.prov.rel.componentOf': '구성 요소',
    'c2pa.prov.rel.inputTo': '입력 소재',
    'c2pa.action.c2pa.created': '생성됨',
    'c2pa.action.c2pa.edited': '편집됨',
    'c2pa.action.c2pa.opened': '열림',
    'c2pa.action.c2pa.placed': '배치됨',
    'c2pa.action.c2pa.cropped': '자르기',
    'c2pa.action.c2pa.resized': '크기 조정',
    'c2pa.action.c2pa.converted': '형식 변환',
    'c2pa.action.c2pa.color_adjustments': '색상 보정',
    'c2pa.action.c2pa.filtered': '필터 적용',
    'c2pa.action.c2pa.drawing': '그리기',
    'c2pa.action.c2pa.published': '게시됨',
    'c2pa.action.c2pa.repackaged': '재패키징',
    'c2pa.action.c2pa.transcoded': '트랜스코딩',
    'c2pa.action.c2pa.watermarked': '워터마크 추가',
    'c2pa.action.c2pa.unknown': '알 수 없는 편집',
    'c2pa.source.trainedAlgorithmicMedia': 'AI 생성 미디어(trainedAlgorithmicMedia)',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': 'AI 생성 요소가 포함된 합성 미디어',
    'c2pa.source.algorithmicMedia': '알고리즘 생성 미디어',
    'c2pa.source.digitalCapture': '디지털 카메라 촬영',
    'c2pa.source.compositeCapture': '실사 합성',
    'c2pa.source.digitalArt': '인간이 제작한 디지털 아트',
    'c2pa.source.humanEdits': '사람이 편집함',
    'c2pa.source.compositeSynthetic': '합성 미디어',
  },
  de: {
    'c2pa.prov.title': 'C2PA-Herkunftsbaum & Bearbeitungsverlauf',
    'c2pa.prov.signer': 'Unterzeichner & Vertrauen',
    'c2pa.prov.tree': 'Herkunftsbaum (Ingredients)',
    'c2pa.prov.timeline': 'Bearbeitungs- & Aktionsverlauf',
    'c2pa.prov.issuer': 'Aussteller',
    'c2pa.prov.common_name': 'Unterzeichner',
    'c2pa.prov.signed_at': 'Signiert am',
    'c2pa.prov.algorithm': 'Algorithmus',
    'c2pa.prov.generator': 'Generator',
    'c2pa.prov.format': 'Format',
    'c2pa.prov.source_type': 'Digitaler Quelltyp',
    'c2pa.prov.software_agent': 'Software / Modell',
    'c2pa.prov.parameters': 'Parameter',
    'c2pa.prov.validation': 'Prüfung',
    'c2pa.prov.active_manifest': 'Aktives Manifest',
    'c2pa.prov.no_manifest': 'Kein eingebettetes C2PA-Manifest',
    'c2pa.prov.cycle': 'Zyklische Referenz erkannt — Durchlauf gestoppt',
    'c2pa.prov.truncated': 'Verschachtelte Ingredients am Tiefenlimit gekürzt',
    'c2pa.prov.actions_count': 'Aktionen',
    'c2pa.prov.ingredients_count': 'Ingredients',
    'c2pa.prov.trust.trusted':
      'Die kryptografische Signatur ist gültig und der Unterzeichner steht auf der Vertrauensliste.',
    'c2pa.prov.trust.valid':
      'Die Signatur passt zum Dateiinhalt, aber die Browser-Engine enthält keine Vertrauensliste zur Identitätsprüfung.',
    'c2pa.prov.trust.expired':
      'Die Signatur passt zum Dateiinhalt, aber das Zertifikat ist abgelaufen.',
    'c2pa.prov.trust.invalid':
      'Signatur- oder Hash-Prüfung fehlgeschlagen; Angaben können nicht verifiziert werden.',
    'c2pa.prov.trust.unsigned': 'Keine überprüfbare C2PA-Signatur gefunden.',
    'c2pa.prov.status.trusted': 'Vertrauenswürdig',
    'c2pa.prov.status.valid': 'Gültig',
    'c2pa.prov.status.expired': 'Abgelaufen',
    'c2pa.prov.status.invalid': 'Ungültig',
    'c2pa.prov.status.unknown': 'Ungeprüft',
    'c2pa.prov.rel.parentOf': 'Vorgänger von',
    'c2pa.prov.rel.componentOf': 'Bestandteil von',
    'c2pa.prov.rel.inputTo': 'Eingabe für',
    'c2pa.action.c2pa.created': 'Erstellt',
    'c2pa.action.c2pa.edited': 'Bearbeitet',
    'c2pa.action.c2pa.opened': 'Geöffnet',
    'c2pa.action.c2pa.placed': 'Platziert',
    'c2pa.action.c2pa.cropped': 'Zugeschnitten',
    'c2pa.action.c2pa.resized': 'Größe geändert',
    'c2pa.action.c2pa.converted': 'Konvertiert',
    'c2pa.action.c2pa.color_adjustments': 'Farbanpassungen',
    'c2pa.action.c2pa.filtered': 'Gefiltert',
    'c2pa.action.c2pa.drawing': 'Zeichnung',
    'c2pa.action.c2pa.published': 'Veröffentlicht',
    'c2pa.action.c2pa.repackaged': 'Neu verpackt',
    'c2pa.action.c2pa.transcoded': 'Transkodiert',
    'c2pa.action.c2pa.watermarked': 'Wasserzeichen hinzugefügt',
    'c2pa.action.c2pa.unknown': 'Unbekannte Bearbeitung',
    'c2pa.source.trainedAlgorithmicMedia': 'KI-generiert (trainedAlgorithmicMedia)',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': 'Komposition mit KI-Elementen',
    'c2pa.source.algorithmicMedia': 'Algorithmisch erzeugte Medien',
    'c2pa.source.digitalCapture': 'Digitale Kameraaufnahme',
    'c2pa.source.compositeCapture': 'Komposition echter Aufnahmen',
    'c2pa.source.digitalArt': 'Menschliche Digitalkunst',
    'c2pa.source.humanEdits': 'Menschliche Bearbeitung',
    'c2pa.source.compositeSynthetic': 'Synthetische Komposition',
  },
  fr: {
    'c2pa.prov.title': 'Provenance C2PA et historique d’édition',
    'c2pa.prov.signer': 'Signataire et confiance',
    'c2pa.prov.tree': 'Arbre de provenance',
    'c2pa.prov.timeline': 'Chronologie des actions',
    'c2pa.prov.issuer': 'Émetteur',
    'c2pa.prov.common_name': 'Signataire',
    'c2pa.prov.signed_at': 'Signé le',
    'c2pa.prov.algorithm': 'Algorithme',
    'c2pa.prov.generator': 'Générateur',
    'c2pa.prov.format': 'Format',
    'c2pa.prov.source_type': 'Type de source numérique',
    'c2pa.prov.software_agent': 'Logiciel / modèle',
    'c2pa.prov.parameters': 'Paramètres',
    'c2pa.prov.validation': 'Validation',
    'c2pa.prov.active_manifest': 'Manifeste actif',
    'c2pa.prov.no_manifest': 'Aucun manifeste C2PA intégré',
    'c2pa.prov.cycle': 'Cycle détecté — parcours interrompu',
    'c2pa.prov.truncated': 'Ingrédients imbriqués tronqués à la limite de profondeur',
    'c2pa.prov.actions_count': 'actions',
    'c2pa.prov.ingredients_count': 'ingrédients',
    'c2pa.prov.trust.trusted':
      'La signature cryptographique est valide et le signataire figure dans la liste de confiance.',
    'c2pa.prov.trust.valid':
      'La signature correspond au contenu du fichier, mais le moteur navigateur n’intègre pas de liste de confiance.',
    'c2pa.prov.trust.expired':
      'La signature correspond au contenu, mais le certificat de signature a expiré.',
    'c2pa.prov.trust.invalid':
      'Échec de la vérification de signature ou de hachage ; les déclarations ne peuvent pas être confirmées.',
    'c2pa.prov.trust.unsigned': 'Aucune signature C2PA vérifiable trouvée.',
    'c2pa.prov.status.trusted': 'Approuvé',
    'c2pa.prov.status.valid': 'Valide',
    'c2pa.prov.status.expired': 'Expiré',
    'c2pa.prov.status.invalid': 'Invalide',
    'c2pa.prov.status.unknown': 'Non vérifié',
    'c2pa.prov.rel.parentOf': 'Parent de',
    'c2pa.prov.rel.componentOf': 'Composant de',
    'c2pa.prov.rel.inputTo': 'Entrée de',
    'c2pa.action.c2pa.created': 'Créé',
    'c2pa.action.c2pa.edited': 'Modifié',
    'c2pa.action.c2pa.opened': 'Ouvert',
    'c2pa.action.c2pa.placed': 'Placé',
    'c2pa.action.c2pa.cropped': 'Recadré',
    'c2pa.action.c2pa.resized': 'Redimensionné',
    'c2pa.action.c2pa.converted': 'Converti',
    'c2pa.action.c2pa.color_adjustments': 'Réglages colorimétriques',
    'c2pa.action.c2pa.filtered': 'Filtré',
    'c2pa.action.c2pa.drawing': 'Dessin',
    'c2pa.action.c2pa.published': 'Publié',
    'c2pa.action.c2pa.repackaged': 'Reconditionné',
    'c2pa.action.c2pa.transcoded': 'Transcodé',
    'c2pa.action.c2pa.watermarked': 'Filigrané',
    'c2pa.action.c2pa.unknown': 'Modification inconnue',
    'c2pa.source.trainedAlgorithmicMedia': 'Généré par IA (trainedAlgorithmicMedia)',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': 'Composite avec éléments générés par IA',
    'c2pa.source.algorithmicMedia': 'Média généré par algorithme',
    'c2pa.source.digitalCapture': 'Capture photo numérique',
    'c2pa.source.compositeCapture': 'Composite de captures réelles',
    'c2pa.source.digitalArt': 'Art numérique humain',
    'c2pa.source.humanEdits': 'Retouches humaines',
    'c2pa.source.compositeSynthetic': 'Composite synthétique',
  },
  es: {
    'c2pa.prov.title': 'Procedencia C2PA e historial de edición',
    'c2pa.prov.signer': 'Firmante y confianza',
    'c2pa.prov.tree': 'Árbol de procedencia',
    'c2pa.prov.timeline': 'Línea de tiempo de acciones',
    'c2pa.prov.issuer': 'Emisor',
    'c2pa.prov.common_name': 'Firmante',
    'c2pa.prov.signed_at': 'Firmado el',
    'c2pa.prov.algorithm': 'Algoritmo',
    'c2pa.prov.generator': 'Generador',
    'c2pa.prov.format': 'Formato',
    'c2pa.prov.source_type': 'Tipo de fuente digital',
    'c2pa.prov.software_agent': 'Software / modelo',
    'c2pa.prov.parameters': 'Parámetros',
    'c2pa.prov.validation': 'Validación',
    'c2pa.prov.active_manifest': 'Manifiesto activo',
    'c2pa.prov.no_manifest': 'Sin manifiesto C2PA incrustado',
    'c2pa.prov.cycle': 'Ciclo detectado — recorrido detenido',
    'c2pa.prov.truncated': 'Ingredientes anidados truncados al límite de profundidad',
    'c2pa.prov.actions_count': 'acciones',
    'c2pa.prov.ingredients_count': 'ingredientes',
    'c2pa.prov.trust.trusted':
      'La firma criptográfica es válida y el firmante está en la lista de confianza.',
    'c2pa.prov.trust.valid':
      'La firma coincide con el contenido del archivo, pero el motor del navegador no incluye lista de confianza.',
    'c2pa.prov.trust.expired':
      'La firma coincide con el contenido, pero el certificado de firma ha caducado.',
    'c2pa.prov.trust.invalid':
      'Falló la validación de la firma o del hash; no se pueden verificar las declaraciones.',
    'c2pa.prov.trust.unsigned': 'No se encontró una firma C2PA verificable.',
    'c2pa.prov.status.trusted': 'Confiable',
    'c2pa.prov.status.valid': 'Válido',
    'c2pa.prov.status.expired': 'Caducado',
    'c2pa.prov.status.invalid': 'Inválido',
    'c2pa.prov.status.unknown': 'Sin verificar',
    'c2pa.prov.rel.parentOf': 'Origen de',
    'c2pa.prov.rel.componentOf': 'Componente de',
    'c2pa.prov.rel.inputTo': 'Entrada para',
    'c2pa.action.c2pa.created': 'Creado',
    'c2pa.action.c2pa.edited': 'Editado',
    'c2pa.action.c2pa.opened': 'Abierto',
    'c2pa.action.c2pa.placed': 'Colocado',
    'c2pa.action.c2pa.cropped': 'Recortado',
    'c2pa.action.c2pa.resized': 'Redimensionado',
    'c2pa.action.c2pa.converted': 'Convertido',
    'c2pa.action.c2pa.color_adjustments': 'Ajustes de color',
    'c2pa.action.c2pa.filtered': 'Filtrado',
    'c2pa.action.c2pa.drawing': 'Dibujo',
    'c2pa.action.c2pa.published': 'Publicado',
    'c2pa.action.c2pa.repackaged': 'Reempaquetado',
    'c2pa.action.c2pa.transcoded': 'Transcodificado',
    'c2pa.action.c2pa.watermarked': 'Con marca de agua',
    'c2pa.action.c2pa.unknown': 'Edición desconocida',
    'c2pa.source.trainedAlgorithmicMedia': 'Generado por IA (trainedAlgorithmicMedia)',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': 'Compuesto con elementos de IA',
    'c2pa.source.algorithmicMedia': 'Medio generado algorítmicamente',
    'c2pa.source.digitalCapture': 'Captura de cámara digital',
    'c2pa.source.compositeCapture': 'Compuesto de capturas reales',
    'c2pa.source.digitalArt': 'Arte digital humano',
    'c2pa.source.humanEdits': 'Edición humana',
    'c2pa.source.compositeSynthetic': 'Compuesto sintético',
  },
  'pt-BR': {
    'c2pa.prov.title': 'Proveniência C2PA e histórico de edição',
    'c2pa.prov.signer': 'Signatário e confiança',
    'c2pa.prov.tree': 'Árvore de proveniência',
    'c2pa.prov.timeline': 'Linha do tempo de ações',
    'c2pa.prov.issuer': 'Emissor',
    'c2pa.prov.common_name': 'Signatário',
    'c2pa.prov.signed_at': 'Assinado em',
    'c2pa.prov.algorithm': 'Algoritmo',
    'c2pa.prov.generator': 'Gerador',
    'c2pa.prov.format': 'Formato',
    'c2pa.prov.source_type': 'Tipo de fonte digital',
    'c2pa.prov.software_agent': 'Software / modelo',
    'c2pa.prov.parameters': 'Parâmetros',
    'c2pa.prov.validation': 'Validação',
    'c2pa.prov.active_manifest': 'Manifesto ativo',
    'c2pa.prov.no_manifest': 'Nenhum manifesto C2PA embutido',
    'c2pa.prov.cycle': 'Ciclo detectado — travessia interrompida',
    'c2pa.prov.truncated': 'Ingredientes aninhados truncados no limite de profundidade',
    'c2pa.prov.actions_count': 'ações',
    'c2pa.prov.ingredients_count': 'ingredientes',
    'c2pa.prov.trust.trusted':
      'A assinatura criptográfica é válida e o signatário está na lista de confiança.',
    'c2pa.prov.trust.valid':
      'A assinatura corresponde ao conteúdo do arquivo, mas o mecanismo do navegador não inclui lista de confiança.',
    'c2pa.prov.trust.expired':
      'A assinatura corresponde ao conteúdo, mas o certificado de assinatura expirou.',
    'c2pa.prov.trust.invalid':
      'Falha na validação da assinatura ou do hash; as declarações não podem ser confirmadas.',
    'c2pa.prov.trust.unsigned': 'Nenhuma assinatura C2PA verificável encontrada.',
    'c2pa.prov.status.trusted': 'Confiável',
    'c2pa.prov.status.valid': 'Válida',
    'c2pa.prov.status.expired': 'Expirada',
    'c2pa.prov.status.invalid': 'Inválida',
    'c2pa.prov.status.unknown': 'Não verificada',
    'c2pa.prov.rel.parentOf': 'Origem de',
    'c2pa.prov.rel.componentOf': 'Componente de',
    'c2pa.prov.rel.inputTo': 'Entrada para',
    'c2pa.action.c2pa.created': 'Criado',
    'c2pa.action.c2pa.edited': 'Editado',
    'c2pa.action.c2pa.opened': 'Aberto',
    'c2pa.action.c2pa.placed': 'Inserido',
    'c2pa.action.c2pa.cropped': 'Recortado',
    'c2pa.action.c2pa.resized': 'Redimensionado',
    'c2pa.action.c2pa.converted': 'Convertido',
    'c2pa.action.c2pa.color_adjustments': 'Ajustes de cor',
    'c2pa.action.c2pa.filtered': 'Filtrado',
    'c2pa.action.c2pa.drawing': 'Desenho',
    'c2pa.action.c2pa.published': 'Publicado',
    'c2pa.action.c2pa.repackaged': 'Reempacotado',
    'c2pa.action.c2pa.transcoded': 'Transcodificado',
    'c2pa.action.c2pa.watermarked': 'Com marca d’água',
    'c2pa.action.c2pa.unknown': 'Edição desconhecida',
    'c2pa.source.trainedAlgorithmicMedia': 'Gerado por IA (trainedAlgorithmicMedia)',
    'c2pa.source.compositeWithTrainedAlgorithmicMedia': 'Composto com elementos de IA',
    'c2pa.source.algorithmicMedia': 'Mídia gerada por algoritmo',
    'c2pa.source.digitalCapture': 'Captura de câmera digital',
    'c2pa.source.compositeCapture': 'Composto de capturas reais',
    'c2pa.source.digitalArt': 'Arte digital humana',
    'c2pa.source.humanEdits': 'Edição humana',
    'c2pa.source.compositeSynthetic': 'Composto sintético',
  },
};
for (const [lang, labels] of Object.entries(C2PA_PROVENANCE_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

// ─── Localized receipt & batch copy export labels ────────────────
const RECEIPT_AND_SHARE_EXPORT_LABELS = {
  'zh-CN': {
    'receipt.header': 'AICheck365 — 信号回执',
    'receipt.section.conclusion': '结论',
    'receipt.section.disclaimer': '免责声明',
    'receipt.field.file': '文件',
    'receipt.field.checked': '检测日期',
    'receipt.field.processing': '处理方式',
    'receipt.field.state': '证据状态',
    'receipt.field.signature': '签名状态',
    'receipt.field.claim_generator': '声明生成器',
    'receipt.field.source_type': 'AI 来源类型',
    'receipt.field.declared_origin': '声明来源',
    'receipt.field.signals': '信号数量',
    'receipt.processing.local': '仅浏览器本地处理',
    'receipt.sig.trusted': '受信任',
    'receipt.sig.valid': '有效',
    'receipt.sig.invalid': '无效',
    'receipt.sig.unsigned': '未签名',
    'receipt.sig.expired': '证书已过期',
    'receipt.conclusion.a': '该文件包含可验证的 AI 来源凭证信号。',
    'receipt.conclusion.b': '该文件包含 AI 相关元数据，但未经加密签名验证。',
    'receipt.conclusion.c': '未发现可识别的来源信号。这不能证明文件由人类创作。',
    'receipt.conclusion.d': '文件存在来源声明，但无法通过验证或存在字段冲突。',
    'receipt.conclusion.heuristic':
      '仅发现启发式线索（文件名、缺失相机字段或画面统计）。文件本身未声明 AI 来源。',
    'receipt.conclusion.expired': '签名与文件内容一致，但签名证书已过期。该来源声明不计为已验证。',
    'receipt.disclaimer': '本结果仅为来源信号解读，不构成法律级真实性鉴定结论。',
    'receipt.citation':
      'AICheck365 对“{file}”的来源解读（{checked}）：状态 {state}。{disclaimer} — aicheck365.com',
    'share.field.file': '文件',
    'share.field.result': '结果',
    'share.field.confidence': '置信度',
    'share.field.declared_origin': '声明来源',
    'share.field.evidence': '证据',
    'share.field.signals': '信号',
    'share.result.ai': '检测到 AI 信号',
    'share.result.none': '未发现 AI 信号',
    'share.evidence.heuristic': '仅有启发式线索，文件本身未声明来源',
    'share.footer': '由 AICheck365 本地分析 (aicheck365.com)',
  },
  'zh-TW': {
    'receipt.header': 'AICheck365 — 訊號回執',
    'receipt.section.conclusion': '結論',
    'receipt.section.disclaimer': '免責聲明',
    'receipt.field.file': '檔案',
    'receipt.field.checked': '檢測日期',
    'receipt.field.processing': '處理方式',
    'receipt.field.state': '證據狀態',
    'receipt.field.signature': '簽章狀態',
    'receipt.field.claim_generator': '聲明產生器',
    'receipt.field.source_type': 'AI 來源類型',
    'receipt.field.declared_origin': '聲明來源',
    'receipt.field.signals': '訊號數量',
    'receipt.processing.local': '僅瀏覽器本機處理',
    'receipt.sig.trusted': '受信任',
    'receipt.sig.valid': '有效',
    'receipt.sig.invalid': '無效',
    'receipt.sig.unsigned': '未簽章',
    'receipt.sig.expired': '憑證已過期',
    'receipt.conclusion.a': '此檔案包含可驗證的 AI 來源憑證訊號。',
    'receipt.conclusion.b': '此檔案包含 AI 相關中繼資料，但未經加密簽章驗證。',
    'receipt.conclusion.c': '未發現可識別的來源訊號。這不能證明檔案由人類創作。',
    'receipt.conclusion.d': '檔案存在來源聲明，但無法完成驗證或欄位衝突。',
    'receipt.conclusion.heuristic':
      '僅發現啟發式線索（檔名、缺少相機欄位或畫面統計）。檔案本身未聲明 AI 來源。',
    'receipt.conclusion.expired': '簽章與檔案內容一致，但簽署憑證已過期。此來源聲明不計為已驗證。',
    'receipt.disclaimer': '本結果僅為來源訊號解讀，不構成法律層級之真實性鑑定結論。',
    'receipt.citation':
      'AICheck365 對「{file}」的來源解讀（{checked}）：狀態 {state}。{disclaimer} — aicheck365.com',
    'share.field.file': '檔案',
    'share.field.result': '結果',
    'share.field.confidence': '可信度',
    'share.field.declared_origin': '聲明來源',
    'share.field.evidence': '證據',
    'share.field.signals': '訊號',
    'share.result.ai': '偵測到 AI 訊號',
    'share.result.none': '未發現 AI 訊號',
    'share.evidence.heuristic': '僅有啟發式線索，檔案本身未聲明來源',
    'share.footer': '由 AICheck365 本機分析 (aicheck365.com)',
  },
  en: {
    'receipt.header': 'AICheck365 — SIGNAL RECEIPT',
    'receipt.section.conclusion': 'Conclusion',
    'receipt.section.disclaimer': 'Disclaimer',
    'receipt.field.file': 'File',
    'receipt.field.checked': 'Checked',
    'receipt.field.processing': 'Processing',
    'receipt.field.state': 'Evidence State',
    'receipt.field.signature': 'Signature',
    'receipt.field.claim_generator': 'Claim Generator',
    'receipt.field.source_type': 'AI Source Type',
    'receipt.field.declared_origin': 'Declared Origin',
    'receipt.field.signals': 'Signals',
    'receipt.processing.local': 'Local browser only',
    'receipt.sig.trusted': 'trusted',
    'receipt.sig.valid': 'valid',
    'receipt.sig.invalid': 'invalid',
    'receipt.sig.unsigned': 'unsigned',
    'receipt.sig.expired': 'certificate expired',
    'receipt.conclusion.a': 'The file contains verifiable AI-origin provenance signals.',
    'receipt.conclusion.b':
      'The file contains AI-related metadata that is not cryptographically signed.',
    'receipt.conclusion.c':
      'No recognizable origin signals were found. This is not proof of human creation.',
    'receipt.conclusion.d':
      'A provenance claim exists but could not be verified, or fields conflict.',
    'receipt.conclusion.heuristic':
      'Only heuristic clues were found (file name, missing camera fields or image statistics). The file itself does not declare an AI origin.',
    'receipt.conclusion.expired':
      'The signature matches the file, but the signing certificate has expired. The provenance claim does not count as verified.',
    'receipt.disclaimer': 'This is a provenance reading, not a legal authenticity verdict.',
    'receipt.citation':
      'AICheck365 provenance reading of "{file}" ({checked}): state {state}. {disclaimer} — aicheck365.com',
    'share.field.file': 'File',
    'share.field.result': 'Result',
    'share.field.confidence': 'Confidence',
    'share.field.declared_origin': 'Declared origin',
    'share.field.evidence': 'Evidence',
    'share.field.signals': 'Signals',
    'share.result.ai': 'AI signals detected',
    'share.result.none': 'No AI signals found',
    'share.evidence.heuristic': 'heuristic clues only, not declared by the file',
    'share.footer': 'Analyzed by AICheck365 (aicheck365.com)',
  },
  ja: {
    'receipt.header': 'AICheck365 — シグナル受領書',
    'receipt.section.conclusion': '結論',
    'receipt.section.disclaimer': '免責事項',
    'receipt.field.file': 'ファイル',
    'receipt.field.checked': '確認日',
    'receipt.field.processing': '処理方式',
    'receipt.field.state': '根拠ステータス',
    'receipt.field.signature': '署名状態',
    'receipt.field.claim_generator': 'クレーム生成元',
    'receipt.field.source_type': 'AI 生成種別',
    'receipt.field.declared_origin': '申告された出所',
    'receipt.field.signals': 'シグナル数',
    'receipt.processing.local': 'ブラウザ内ローカル処理のみ',
    'receipt.sig.trusted': '信頼済み',
    'receipt.sig.valid': '有効',
    'receipt.sig.invalid': '無効',
    'receipt.sig.unsigned': '未署名',
    'receipt.sig.expired': '証明書期限切れ',
    'receipt.conclusion.a': 'このファイルには検証可能な AI 生成の来歴シグナルが含まれています。',
    'receipt.conclusion.b': 'このファイルには暗号署名のない AI 関連メタデータが含まれています。',
    'receipt.conclusion.c':
      '識別可能な出所シグナルは見つかりませんでした。これは人間による制作の証明ではありません。',
    'receipt.conclusion.d': '来歴クレームは存在しますが、検証できないか項目が矛盾しています。',
    'receipt.conclusion.heuristic':
      'ヒューリスティックな手がかりのみが見つかりました（ファイル名、カメラ情報の欠落、または画像統計）。ファイル自体は AI 由来を申告していません。',
    'receipt.conclusion.expired':
      '署名はファイルと一致していますが、署名証明書の有効期限が切れています。この来歴クレームは検証済みとは見なされません。',
    'receipt.disclaimer': 'これは来歴シグナルの読み取り結果であり、法的な真偽判定ではありません。',
    'receipt.citation':
      'AICheck365 による「{file}」の来歴読み取り（{checked}）：状態 {state}。{disclaimer} — aicheck365.com',
    'share.field.file': 'ファイル',
    'share.field.result': '結果',
    'share.field.confidence': '信頼度',
    'share.field.declared_origin': '申告された出所',
    'share.field.evidence': '根拠',
    'share.field.signals': 'シグナル',
    'share.result.ai': 'AI シグナルを検出',
    'share.result.none': 'AI シグナルなし',
    'share.evidence.heuristic': 'ヒューリスティックな手がかりのみ（ファイルによる申告なし）',
    'share.footer': 'AICheck365 によりローカル解析 (aicheck365.com)',
  },
  ko: {
    'receipt.header': 'AICheck365 — 신호 영수증',
    'receipt.section.conclusion': '결론',
    'receipt.section.disclaimer': '면책 조항',
    'receipt.field.file': '파일',
    'receipt.field.checked': '검사 날짜',
    'receipt.field.processing': '처리 방식',
    'receipt.field.state': '근거 상태',
    'receipt.field.signature': '서명 상태',
    'receipt.field.claim_generator': '클레임 생성기',
    'receipt.field.source_type': 'AI 출처 유형',
    'receipt.field.declared_origin': '선언된 출처',
    'receipt.field.signals': '신호 수',
    'receipt.processing.local': '브라우저 로컬 처리 전용',
    'receipt.sig.trusted': '신뢰됨',
    'receipt.sig.valid': '유효함',
    'receipt.sig.invalid': '유효하지 않음',
    'receipt.sig.unsigned': '서명 없음',
    'receipt.sig.expired': '인증서 만료됨',
    'receipt.conclusion.a': '이 파일에는 검증 가능한 AI 출처 이력 신호가 포함되어 있습니다.',
    'receipt.conclusion.b':
      '이 파일에는 암호화 서명이 없는 AI 관련 메타데이터가 포함되어 있습니다.',
    'receipt.conclusion.c':
      '식별 가능한 출처 신호를 찾지 못했습니다. 이는 사람이 제작했다는 증명이 아닙니다.',
    'receipt.conclusion.d': '출처 선언이 존재하지만 검증할 수 없거나 필드가 충돌합니다.',
    'receipt.conclusion.heuristic':
      '휴리스틱 단서만 발견되었습니다(파일 이름, 카메라 필드 누락 또는 이미지 통계). 파일 자체는 AI 출처를 선언하지 않았습니다.',
    'receipt.conclusion.expired':
      '서명은 파일과 일치하지만 서명 인증서가 만료되었습니다. 이 출처 선언은 검증된 것으로 간주되지 않습니다.',
    'receipt.disclaimer': '이 결과는 출처 신호 판독이며 법적 진위 판정이 아닙니다.',
    'receipt.citation':
      'AICheck365의 "{file}" 출처 판독({checked}): 상태 {state}. {disclaimer} — aicheck365.com',
    'share.field.file': '파일',
    'share.field.result': '결과',
    'share.field.confidence': '신뢰도',
    'share.field.declared_origin': '선언된 출처',
    'share.field.evidence': '근거',
    'share.field.signals': '신호',
    'share.result.ai': 'AI 신호 감지됨',
    'share.result.none': 'AI 신호 없음',
    'share.evidence.heuristic': '휴리스틱 단서만 있음(파일에 선언되지 않음)',
    'share.footer': 'AICheck365에서 로컬 분석됨 (aicheck365.com)',
  },
  de: {
    'receipt.header': 'AICheck365 — SIGNAL-NACHWEIS',
    'receipt.section.conclusion': 'Fazit',
    'receipt.section.disclaimer': 'Hinweis',
    'receipt.field.file': 'Datei',
    'receipt.field.checked': 'Geprüft am',
    'receipt.field.processing': 'Verarbeitung',
    'receipt.field.state': 'Nachweisstatus',
    'receipt.field.signature': 'Signatur',
    'receipt.field.claim_generator': 'Claim-Generator',
    'receipt.field.source_type': 'KI-Quelltyp',
    'receipt.field.declared_origin': 'Deklarierte Herkunft',
    'receipt.field.signals': 'Signale',
    'receipt.processing.local': 'Nur lokal im Browser',
    'receipt.sig.trusted': 'vertrauenswürdig',
    'receipt.sig.valid': 'gültig',
    'receipt.sig.invalid': 'ungültig',
    'receipt.sig.unsigned': 'unsigniert',
    'receipt.sig.expired': 'Zertifikat abgelaufen',
    'receipt.conclusion.a':
      'Die Datei enthält überprüfbare Herkunftssignale für eine KI-Erzeugung.',
    'receipt.conclusion.b':
      'Die Datei enthält KI-bezogene Metadaten, die nicht kryptografisch signiert sind.',
    'receipt.conclusion.c':
      'Es wurden keine erkennbaren Herkunftssignale gefunden. Dies ist kein Beweis für menschliche Urheberschaft.',
    'receipt.conclusion.d':
      'Eine Herkunftsangabe ist vorhanden, konnte aber nicht verifiziert werden oder Felder widersprechen sich.',
    'receipt.conclusion.heuristic':
      'Es wurden nur heuristische Hinweise gefunden (Dateiname, fehlende Kamerafelder oder Bildstatistiken). Die Datei selbst deklariert keine KI-Herkunft.',
    'receipt.conclusion.expired':
      'Die Signatur stimmt mit der Datei überein, aber das Signaturzertifikat ist abgelaufen. Die Herkunftsangabe gilt nicht als verifiziert.',
    'receipt.disclaimer':
      'Dies ist eine Herkunftsauswertung und kein rechtsverbindliches Echtheitsurteil.',
    'receipt.citation':
      'AICheck365-Herkunftsauswertung von „{file}“ ({checked}): Status {state}. {disclaimer} — aicheck365.com',
    'share.field.file': 'Datei',
    'share.field.result': 'Ergebnis',
    'share.field.confidence': 'Konfidenz',
    'share.field.declared_origin': 'Deklarierte Herkunft',
    'share.field.evidence': 'Nachweis',
    'share.field.signals': 'Signale',
    'share.result.ai': 'KI-Signale erkannt',
    'share.result.none': 'Keine KI-Signale gefunden',
    'share.evidence.heuristic': 'nur heuristische Hinweise, nicht von der Datei deklariert',
    'share.footer': 'Analysiert mit AICheck365 (aicheck365.com)',
  },
  fr: {
    'receipt.header': 'AICheck365 — REÇU DE SIGNAUX',
    'receipt.section.conclusion': 'Conclusion',
    'receipt.section.disclaimer': 'Avertissement',
    'receipt.field.file': 'Fichier',
    'receipt.field.checked': 'Date de contrôle',
    'receipt.field.processing': 'Traitement',
    'receipt.field.state': 'État des preuves',
    'receipt.field.signature': 'Signature',
    'receipt.field.claim_generator': 'Générateur de déclaration',
    'receipt.field.source_type': 'Type de source IA',
    'receipt.field.declared_origin': 'Origine déclarée',
    'receipt.field.signals': 'Signaux',
    'receipt.processing.local': 'Traitement local dans le navigateur uniquement',
    'receipt.sig.trusted': 'approuvée',
    'receipt.sig.valid': 'valide',
    'receipt.sig.invalid': 'invalide',
    'receipt.sig.unsigned': 'non signée',
    'receipt.sig.expired': 'certificat expiré',
    'receipt.conclusion.a':
      'Le fichier contient des signaux de provenance vérifiables indiquant une origine IA.',
    'receipt.conclusion.b':
      'Le fichier contient des métadonnées liées à l’IA qui ne sont pas signées cryptographiquement.',
    'receipt.conclusion.c':
      'Aucun signal d’origine reconnaissable n’a été trouvé. Cela ne prouve pas une création humaine.',
    'receipt.conclusion.d':
      'Une déclaration de provenance existe mais n’a pas pu être vérifiée, ou des champs sont contradictoires.',
    'receipt.conclusion.heuristic':
      'Seuls des indices heuristiques ont été trouvés (nom de fichier, champs d’appareil photo absents ou statistiques d’image). Le fichier ne déclare pas lui-même une origine IA.',
    'receipt.conclusion.expired':
      'La signature correspond au fichier, mais le certificat de signature a expiré. La déclaration de provenance n’est pas considérée comme vérifiée.',
    'receipt.disclaimer':
      'Ceci est une lecture de provenance et non un verdict juridique d’authenticité.',
    'receipt.citation':
      'Lecture de provenance AICheck365 de « {file} » ({checked}) : état {state}. {disclaimer} — aicheck365.com',
    'share.field.file': 'Fichier',
    'share.field.result': 'Résultat',
    'share.field.confidence': 'Confiance',
    'share.field.declared_origin': 'Origine déclarée',
    'share.field.evidence': 'Preuves',
    'share.field.signals': 'Signaux',
    'share.result.ai': 'Signaux IA détectés',
    'share.result.none': 'Aucun signal IA détecté',
    'share.evidence.heuristic': 'indices heuristiques uniquement, non déclarés par le fichier',
    'share.footer': 'Analysé avec AICheck365 (aicheck365.com)',
  },
  es: {
    'receipt.header': 'AICheck365 — RECIBO DE SEÑALES',
    'receipt.section.conclusion': 'Conclusión',
    'receipt.section.disclaimer': 'Aviso legal',
    'receipt.field.file': 'Archivo',
    'receipt.field.checked': 'Fecha de revisión',
    'receipt.field.processing': 'Procesamiento',
    'receipt.field.state': 'Estado de evidencia',
    'receipt.field.signature': 'Firma',
    'receipt.field.claim_generator': 'Generador de declaración',
    'receipt.field.source_type': 'Tipo de fuente IA',
    'receipt.field.declared_origin': 'Origen declarado',
    'receipt.field.signals': 'Señales',
    'receipt.processing.local': 'Solo local en el navegador',
    'receipt.sig.trusted': 'de confianza',
    'receipt.sig.valid': 'válida',
    'receipt.sig.invalid': 'no válida',
    'receipt.sig.unsigned': 'sin firma',
    'receipt.sig.expired': 'certificado caducado',
    'receipt.conclusion.a': 'El archivo contiene señales de procedencia verificables de origen IA.',
    'receipt.conclusion.b':
      'El archivo contiene metadatos relacionados con IA sin firma criptográfica.',
    'receipt.conclusion.c':
      'No se encontraron señales de origen reconocibles. Esto no demuestra creación humana.',
    'receipt.conclusion.d':
      'Existe una declaración de procedencia pero no se pudo verificar o los campos entran en conflicto.',
    'receipt.conclusion.heuristic':
      'Solo se encontraron indicios heurísticos (nombre de archivo, ausencia de campos de cámara o estadísticas de imagen). El archivo no declara por sí mismo un origen IA.',
    'receipt.conclusion.expired':
      'La firma coincide con el archivo, pero el certificado de firma ha caducado. La declaración de procedencia no cuenta como verificada.',
    'receipt.disclaimer':
      'Esta es una lectura de procedencia, no un veredicto legal de autenticidad.',
    'receipt.citation':
      'Lectura de procedencia de AICheck365 de "{file}" ({checked}): estado {state}. {disclaimer} — aicheck365.com',
    'share.field.file': 'Archivo',
    'share.field.result': 'Resultado',
    'share.field.confidence': 'Confianza',
    'share.field.declared_origin': 'Origen declarado',
    'share.field.evidence': 'Evidencia',
    'share.field.signals': 'Señales',
    'share.result.ai': 'Señales de IA detectadas',
    'share.result.none': 'No se encontraron señales de IA',
    'share.evidence.heuristic': 'solo indicios heurísticos, no declarados por el archivo',
    'share.footer': 'Analizado con AICheck365 (aicheck365.com)',
  },
  'pt-BR': {
    'receipt.header': 'AICheck365 — RECIBO DE SINAIS',
    'receipt.section.conclusion': 'Conclusão',
    'receipt.section.disclaimer': 'Aviso legal',
    'receipt.field.file': 'Arquivo',
    'receipt.field.checked': 'Verificado em',
    'receipt.field.processing': 'Processamento',
    'receipt.field.state': 'Estado da evidência',
    'receipt.field.signature': 'Assinatura',
    'receipt.field.claim_generator': 'Gerador da declaração',
    'receipt.field.source_type': 'Tipo de origem IA',
    'receipt.field.declared_origin': 'Origem declarada',
    'receipt.field.signals': 'Sinais',
    'receipt.processing.local': 'Apenas local no navegador',
    'receipt.sig.trusted': 'confiável',
    'receipt.sig.valid': 'válida',
    'receipt.sig.invalid': 'inválida',
    'receipt.sig.unsigned': 'sem assinatura',
    'receipt.sig.expired': 'certificado expirado',
    'receipt.conclusion.a': 'O arquivo contém sinais de proveniência verificáveis de origem IA.',
    'receipt.conclusion.b':
      'O arquivo contém metadados relacionados a IA sem assinatura criptográfica.',
    'receipt.conclusion.c':
      'Nenhum sinal de origem reconhecível foi encontrado. Isso não prova criação humana.',
    'receipt.conclusion.d':
      'Existe uma declaração de proveniência, mas ela não pôde ser verificada ou há campos conflitantes.',
    'receipt.conclusion.heuristic':
      'Apenas indícios heurísticos foram encontrados (nome do arquivo, ausência de campos de câmera ou estatísticas de imagem). O arquivo em si não declara origem por IA.',
    'receipt.conclusion.expired':
      'A assinatura corresponde ao arquivo, mas o certificado de assinatura expirou. A declaração de proveniência não conta como verificada.',
    'receipt.disclaimer':
      'Esta é uma leitura de proveniência, não um parecer jurídico de autenticidade.',
    'receipt.citation':
      'Leitura de proveniência do AICheck365 para "{file}" ({checked}): estado {state}. {disclaimer} — aicheck365.com',
    'share.field.file': 'Arquivo',
    'share.field.result': 'Resultado',
    'share.field.confidence': 'Confiança',
    'share.field.declared_origin': 'Origem declarada',
    'share.field.evidence': 'Evidência',
    'share.field.signals': 'Sinais',
    'share.result.ai': 'Sinais de IA detectados',
    'share.result.none': 'Nenhum sinal de IA encontrado',
    'share.evidence.heuristic': 'apenas indícios heurísticos, não declarados pelo arquivo',
    'share.footer': 'Analisado por AICheck365 (aicheck365.com)',
  },
};
for (const [lang, labels] of Object.entries(RECEIPT_AND_SHARE_EXPORT_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

const UPLOAD_VALIDATION_LABELS = {
  'zh-CN': {
    'status.unsupported_files': '已跳过 {count} 个不支持的文件（{names}）。支持格式：{formats}。',
    'status.duplicate_files': '已跳过 {count} 个重复文件（{names}）。',
    'status.added_with_skips': '已添加 {added} 个文件。{details}',
    'status.busy_drop': '当前正在分析，请等待完成或取消后再添加文件。',
    'status.batch_partial_failed':
      '已完成 {succeeded}/{total} 个文件，{failed} 个失败。请查看下方错误详情。',
    'status.batch_all_failed': '全部 {failed} 个文件分析失败。请查看下方错误详情。',
    'batch.failed': '个失败',
    'batch.status_error': '分析失败',
    'batch.error_heading': '文件分析失败',
  },
  'zh-TW': {
    'status.unsupported_files': '已略過 {count} 個不支援的檔案（{names}）。支援格式：{formats}。',
    'status.duplicate_files': '已略過 {count} 個重複檔案（{names}）。',
    'status.added_with_skips': '已加入 {added} 個檔案。{details}',
    'status.busy_drop': '目前正在分析，請等待完成或取消後再加入檔案。',
    'status.batch_partial_failed':
      '已完成 {succeeded}/{total} 個檔案，{failed} 個失敗。請查看下方錯誤詳情。',
    'status.batch_all_failed': '全部 {failed} 個檔案分析失敗。請查看下方錯誤詳情。',
    'batch.failed': '個失敗',
    'batch.status_error': '分析失敗',
    'batch.error_heading': '檔案分析失敗',
  },
  en: {
    'status.unsupported_files':
      'Skipped {count} unsupported file(s) ({names}). Accepted formats: {formats}.',
    'status.duplicate_files': 'Skipped {count} duplicate file(s) already in queue ({names}).',
    'status.added_with_skips': 'Added {added} file(s). {details}',
    'status.busy_drop':
      'Analysis is in progress. Wait for it to finish or cancel before adding more files.',
    'status.batch_partial_failed':
      'Completed {succeeded} of {total} files; {failed} failed. Review the error details below.',
    'status.batch_all_failed':
      'All {failed} files failed to analyze. Review the error details below.',
    'batch.failed': 'failed',
    'batch.status_error': 'Error',
    'batch.error_heading': 'Analysis failed',
  },
  ja: {
    'status.unsupported_files':
      '未対応のファイル {count} 件をスキップしました（{names}）。対応形式：{formats}。',
    'status.duplicate_files': '重複ファイル {count} 件をスキップしました（{names}）。',
    'status.added_with_skips': '{added} 件を追加しました。{details}',
    'status.busy_drop':
      '解析を実行中です。完了するかキャンセルしてからファイルを追加してください。',
    'status.batch_partial_failed':
      '{total} 件中 {succeeded} 件を完了、{failed} 件が失敗しました。下のエラー詳細を確認してください。',
    'status.batch_all_failed':
      '全 {failed} 件の解析に失敗しました。下のエラー詳細を確認してください。',
    'batch.failed': '件失敗',
    'batch.status_error': 'エラー',
    'batch.error_heading': '解析に失敗しました',
  },
  ko: {
    'status.unsupported_files':
      '지원되지 않는 파일 {count}개를 건너뛰었습니다({names}). 지원 형식: {formats}.',
    'status.duplicate_files': '중복 파일 {count}개를 건너뛰었습니다({names}).',
    'status.added_with_skips': '{added}개 파일을 추가했습니다. {details}',
    'status.busy_drop': '분석이 진행 중입니다. 완료되거나 취소한 뒤 파일을 추가해 주세요.',
    'status.batch_partial_failed':
      '{total}개 중 {succeeded}개 완료, {failed}개 실패했습니다. 아래 오류 세부 정보를 확인하세요.',
    'status.batch_all_failed':
      '전체 {failed}개 파일 분석에 실패했습니다. 아래 오류 세부 정보를 확인하세요.',
    'batch.failed': '개 실패',
    'batch.status_error': '오류',
    'batch.error_heading': '분석 실패',
  },
  de: {
    'status.unsupported_files':
      '{count} nicht unterstützte Datei(en) übersprungen ({names}). Unterstützte Formate: {formats}.',
    'status.duplicate_files':
      '{count} doppelte Datei(en) bereits in der Warteschlange übersprungen ({names}).',
    'status.added_with_skips': '{added} Datei(en) hinzugefügt. {details}',
    'status.busy_drop':
      'Die Analyse läuft bereits. Warten Sie bis zum Abschluss oder brechen Sie ab, bevor Sie weitere Dateien hinzufügen.',
    'status.batch_partial_failed':
      '{succeeded} von {total} Dateien abgeschlossen; {failed} fehlgeschlagen. Details siehe unten.',
    'status.batch_all_failed':
      'Alle {failed} Dateien konnten nicht analysiert werden. Details siehe unten.',
    'batch.failed': 'fehlgeschlagen',
    'batch.status_error': 'Fehler',
    'batch.error_heading': 'Analyse fehlgeschlagen',
  },
  fr: {
    'status.unsupported_files':
      '{count} fichier(s) non pris en charge ignoré(s) ({names}). Formats acceptés : {formats}.',
    'status.duplicate_files': '{count} doublon(s) déjà dans la file ignoré(s) ({names}).',
    'status.added_with_skips': '{added} fichier(s) ajouté(s). {details}',
    'status.busy_drop':
      'Analyse en cours. Attendez la fin ou annulez avant d’ajouter d’autres fichiers.',
    'status.batch_partial_failed':
      '{succeeded} sur {total} fichiers analysés ; {failed} en échec. Consultez les détails ci-dessous.',
    'status.batch_all_failed':
      'Échec de l’analyse des {failed} fichiers. Consultez les détails ci-dessous.',
    'batch.failed': 'en échec',
    'batch.status_error': 'Erreur',
    'batch.error_heading': 'Échec de l’analyse',
  },
  es: {
    'status.unsupported_files':
      'Se omitieron {count} archivo(s) no admitidos ({names}). Formatos aceptados: {formats}.',
    'status.duplicate_files': 'Se omitieron {count} archivo(s) duplicados ya en la cola ({names}).',
    'status.added_with_skips': 'Se agregaron {added} archivo(s). {details}',
    'status.busy_drop':
      'El análisis está en curso. Espera a que termine o cancélalo antes de agregar más archivos.',
    'status.batch_partial_failed':
      'Completados {succeeded} de {total} archivos; {failed} fallaron. Revisa los detalles abajo.',
    'status.batch_all_failed':
      'Falló el análisis de los {failed} archivos. Revisa los detalles abajo.',
    'batch.failed': 'con error',
    'batch.status_error': 'Error',
    'batch.error_heading': 'Error de análisis',
  },
  'pt-BR': {
    'status.unsupported_files':
      '{count} arquivo(s) não suportado(s) ignorado(s) ({names}). Formatos aceitos: {formats}.',
    'status.duplicate_files': '{count} arquivo(s) duplicado(s) já na fila ignorado(s) ({names}).',
    'status.added_with_skips': '{added} arquivo(s) adicionado(s). {details}',
    'status.busy_drop':
      'A análise está em andamento. Aguarde concluir ou cancele antes de adicionar mais arquivos.',
    'status.batch_partial_failed':
      '{succeeded} de {total} arquivos concluídos; {failed} falharam. Veja os detalhes abaixo.',
    'status.batch_all_failed':
      'Todos os {failed} arquivos falharam na análise. Veja os detalhes abaixo.',
    'batch.failed': 'com erro',
    'batch.status_error': 'Erro',
    'batch.error_heading': 'Falha na análise',
  },
};
for (const [lang, labels] of Object.entries(UPLOAD_VALIDATION_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

const SHARE_AND_HISTORY_EXPORT_LABELS = {
  'zh-CN': {
    'receipt.btn.share_link': '复制分享链接',
    'receipt.share_name_note': '分享链接包含文件名，拿到链接的人都能看到。',
    'receipt.share_banner':
      '这是从链接中读取的分享摘要。没有上传任何媒体文件，本页也没有检测过该文件。这类链接任何人都能修改，请用原始文件自行检测确认。',
    'receipt.share_verify_cta': '检测文件',
    'history.export_csv': '导出 CSV',
    'history.export_json': '导出 JSON',
    'history.row.png': '下载 {name} 的 PNG 回执',
    'history.row.json': '下载 {name} 的 JSON 回执',
    'history.row.share': '复制 {name} 的分享链接',
    'history.exported': '已导出 {name}。',
    'history.export_failed': '导出失败，请重试。',
  },
  'zh-TW': {
    'receipt.btn.share_link': '複製分享連結',
    'receipt.share_name_note': '分享連結包含檔案名稱，拿到連結的人都看得到。',
    'receipt.share_banner':
      '這是從連結讀取的分享摘要。沒有上傳任何媒體檔案，本頁也沒有檢測過該檔案。這類連結任何人都能修改，請用原始檔案自行檢測確認。',
    'receipt.share_verify_cta': '檢測檔案',
    'history.export_csv': '匯出 CSV',
    'history.export_json': '匯出 JSON',
    'history.row.png': '下載 {name} 的 PNG 回執',
    'history.row.json': '下載 {name} 的 JSON 回執',
    'history.row.share': '複製 {name} 的分享連結',
    'history.exported': '已匯出 {name}。',
    'history.export_failed': '匯出失敗，請重試。',
  },
  en: {
    'receipt.btn.share_link': 'Copy share link',
    'receipt.share_name_note':
      'The share link includes the file name. Anyone with the link can see it.',
    'receipt.share_banner':
      'This is a shared summary read from the link. No media file was uploaded, and this page has not checked the file. Anyone can edit such a link, so check the original file yourself.',
    'receipt.share_verify_cta': 'Check a file',
    'history.export_csv': 'Export CSV',
    'history.export_json': 'Export JSON',
    'history.row.png': 'Download PNG receipt for {name}',
    'history.row.json': 'Download JSON receipt for {name}',
    'history.row.share': 'Copy share link for {name}',
    'history.exported': 'Exported {name}.',
    'history.export_failed': 'Export failed. Please try again.',
  },
  ja: {
    'receipt.btn.share_link': '共有リンクをコピー',
    'receipt.share_name_note':
      '共有リンクにはファイル名が含まれ、リンクを知っている人は誰でも見られます。',
    'receipt.share_banner':
      'リンクから読み込んだ共有用の要約です。メディアファイルはアップロードされておらず、このページではファイルを判定していません。リンクの内容は誰でも書き換えられるため、元のファイルでご自身で確認してください。',
    'receipt.share_verify_cta': 'ファイルを判定する',
    'history.export_csv': 'CSVで書き出す',
    'history.export_json': 'JSONで書き出す',
    'history.row.png': '{name} のPNGレシートをダウンロード',
    'history.row.json': '{name} のJSONレシートをダウンロード',
    'history.row.share': '{name} の共有リンクをコピー',
    'history.exported': '{name} を書き出しました。',
    'history.export_failed': '書き出しに失敗しました。もう一度お試しください。',
  },
  ko: {
    'receipt.btn.share_link': '공유 링크 복사',
    'receipt.share_name_note':
      '공유 링크에는 파일 이름이 포함되며, 링크를 가진 사람은 누구나 볼 수 있습니다.',
    'receipt.share_banner':
      '링크에서 읽은 공유 요약입니다. 미디어 파일은 업로드되지 않았고, 이 페이지에서 파일을 검사하지 않았습니다. 이런 링크는 누구나 수정할 수 있으니 원본 파일로 직접 확인하세요.',
    'receipt.share_verify_cta': '파일 검사하기',
    'history.export_csv': 'CSV 내보내기',
    'history.export_json': 'JSON 내보내기',
    'history.row.png': '{name} PNG 영수증 다운로드',
    'history.row.json': '{name} JSON 영수증 다운로드',
    'history.row.share': '{name} 공유 링크 복사',
    'history.exported': '{name} 내보내기 완료.',
    'history.export_failed': '내보내지 못했습니다. 다시 시도하세요.',
  },
  de: {
    'receipt.btn.share_link': 'Link zum Teilen kopieren',
    'receipt.share_name_note':
      'Der Link zum Teilen enthält den Dateinamen. Alle, die den Link haben, können ihn sehen.',
    'receipt.share_banner':
      'Diese geteilte Zusammenfassung stammt aus dem Link. Es wurde keine Mediendatei hochgeladen, und diese Seite hat die Datei nicht geprüft. Solche Links kann jeder ändern, prüfen Sie deshalb die Originaldatei selbst.',
    'receipt.share_verify_cta': 'Datei prüfen',
    'history.export_csv': 'CSV exportieren',
    'history.export_json': 'JSON exportieren',
    'history.row.png': 'PNG-Beleg für {name} herunterladen',
    'history.row.json': 'JSON-Beleg für {name} herunterladen',
    'history.row.share': 'Link zum Teilen für {name} kopieren',
    'history.exported': '{name} exportiert.',
    'history.export_failed': 'Export fehlgeschlagen. Bitte erneut versuchen.',
  },
  fr: {
    'receipt.btn.share_link': 'Copier le lien de partage',
    'receipt.share_name_note':
      'Le lien de partage contient le nom du fichier. Toute personne qui a le lien peut le voir.',
    'receipt.share_banner':
      'Ce résumé partagé provient du lien. Aucun fichier multimédia n’a été envoyé et cette page n’a pas vérifié le fichier. N’importe qui peut modifier un tel lien : vérifiez vous-même le fichier original.',
    'receipt.share_verify_cta': 'Vérifier un fichier',
    'history.export_csv': 'Exporter en CSV',
    'history.export_json': 'Exporter en JSON',
    'history.row.png': 'Télécharger le reçu PNG de {name}',
    'history.row.json': 'Télécharger le reçu JSON de {name}',
    'history.row.share': 'Copier le lien de partage de {name}',
    'history.exported': '{name} exporté.',
    'history.export_failed': 'Échec de l’export. Veuillez réessayer.',
  },
  es: {
    'receipt.btn.share_link': 'Copiar enlace para compartir',
    'receipt.share_name_note':
      'El enlace para compartir incluye el nombre del archivo. Cualquiera que tenga el enlace puede verlo.',
    'receipt.share_banner':
      'Este resumen compartido se ha leído del enlace. No se subió ningún archivo y esta página no ha comprobado el archivo. Cualquiera puede modificar un enlace así, por lo que conviene comprobar el archivo original.',
    'receipt.share_verify_cta': 'Comprobar un archivo',
    'history.export_csv': 'Exportar CSV',
    'history.export_json': 'Exportar JSON',
    'history.row.png': 'Descargar el recibo PNG de {name}',
    'history.row.json': 'Descargar el recibo JSON de {name}',
    'history.row.share': 'Copiar el enlace para compartir de {name}',
    'history.exported': '{name} exportado.',
    'history.export_failed': 'No se pudo exportar. Inténtalo de nuevo.',
  },
  'pt-BR': {
    'receipt.btn.share_link': 'Copiar link de compartilhamento',
    'receipt.share_name_note':
      'O link de compartilhamento inclui o nome do arquivo. Qualquer pessoa com o link pode vê-lo.',
    'receipt.share_banner':
      'Este resumo compartilhado foi lido do link. Nenhum arquivo de mídia foi enviado e esta página não verificou o arquivo. Qualquer pessoa pode alterar um link assim, então verifique você mesmo o arquivo original.',
    'receipt.share_verify_cta': 'Verificar um arquivo',
    'history.export_csv': 'Exportar CSV',
    'history.export_json': 'Exportar JSON',
    'history.row.png': 'Baixar o recibo PNG de {name}',
    'history.row.json': 'Baixar o recibo JSON de {name}',
    'history.row.share': 'Copiar o link de compartilhamento de {name}',
    'history.exported': '{name} exportado.',
    'history.export_failed': 'Falha ao exportar. Tente novamente.',
  },
};

for (const [lang, labels] of Object.entries(SHARE_AND_HISTORY_EXPORT_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

const SUPPORTED_LANGS = Object.keys(translations);
// Language the server rendered this document in. Title and description are
// already localized in the HTML for that language, so they are only rewritten
// when the page is shown in a different language without a navigation.
const SERVER_LANG = typeof document !== 'undefined' ? document.documentElement.lang : '';
const LOCALIZED_TOOL_LANGS = ['en'];

function langFromPathname(pathname = window.location.pathname) {
  const segment = pathname.split('/').filter(Boolean)[0];
  return SUPPORTED_LANGS.includes(segment) ? segment : null;
}

function stripLangFromPathname(pathname = window.location.pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length && SUPPORTED_LANGS.includes(parts[0])) parts.shift();
  return parts.length ? `/${parts.join('/')}/` : '/';
}

function withLangInPathname(pathname, lang) {
  const cleanPath = stripLangFromPathname(pathname);
  if (cleanPath.startsWith('/tools/') && lang !== 'zh-CN' && !LOCALIZED_TOOL_LANGS.includes(lang)) {
    return `/${lang}/`;
  }
  if (lang === 'zh-CN') {
    return cleanPath;
  }
  return cleanPath === '/' ? `/${lang}/` : `/${lang}${cleanPath}`;
}

// ─── Video frame timeline & click-to-seek labels (merged above) ──
const FRAME_TIMELINE_LABELS = {
  'zh-CN': {
    'video.timeline.title': '视频帧时间线',
    'video.timeline.summary': '已抽样 {total} 帧 · {flagged} 帧命中',
    'video.timeline.summary_clean': '已抽样 {total} 帧 · 未命中水印',
    'video.timeline.status.clean': '正常',
    'video.timeline.status.flagged': '命中',
    'video.timeline.status.skipped': '跳过',
    'video.timeline.seek_aria': '跳转到 {time}（{status}）',
    'video.timeline.history_note': '历史记录不含视频本体，重新拖入原视频即可点击跳转预览。',
    'video.timeline.skipped_notice': '容器元数据已命中信号，默认跳过视频帧抽样。',
    'video.timeline.run_frames': '执行视频帧抽样',
    'video.timeline.running_frames': '正在抽样视频帧…',
  },
  'zh-TW': {
    'video.timeline.title': '影片影格時間線',
    'video.timeline.summary': '已抽樣 {total} 格 · {flagged} 格命中',
    'video.timeline.summary_clean': '已抽樣 {total} 格 · 未命中浮水印',
    'video.timeline.status.clean': '正常',
    'video.timeline.status.flagged': '命中',
    'video.timeline.status.skipped': '略過',
    'video.timeline.seek_aria': '跳轉到 {time}（{status}）',
    'video.timeline.history_note': '歷史紀錄不含影片本體，重新拖入原影片即可點擊跳轉預覽。',
    'video.timeline.skipped_notice': '容器元數據已命中訊號，預設略過影片影格抽樣。',
    'video.timeline.run_frames': '執行影格抽樣',
    'video.timeline.running_frames': '正在抽樣影格…',
  },
  en: {
    'video.timeline.title': 'Frame timeline',
    'video.timeline.summary': '{total} sampled · {flagged} flagged',
    'video.timeline.summary_clean': '{total} sampled · all clean',
    'video.timeline.status.clean': 'Clean',
    'video.timeline.status.flagged': 'Flagged',
    'video.timeline.status.skipped': 'Skipped',
    'video.timeline.seek_aria': 'Seek to {time} ({status})',
    'video.timeline.history_note':
      'Saved history report — re-open the video file to enable click-to-seek.',
    'video.timeline.skipped_notice':
      'Frame sampling was skipped by default because container metadata already found signals.',
    'video.timeline.run_frames': 'Run frame check',
    'video.timeline.running_frames': 'Sampling frames…',
  },
  ja: {
    'video.timeline.title': 'フレームタイムライン',
    'video.timeline.summary': '{total}フレーム抽出 · {flagged}件検出',
    'video.timeline.summary_clean': '{total}フレーム抽出 · 検出なし',
    'video.timeline.status.clean': '正常',
    'video.timeline.status.flagged': '検出',
    'video.timeline.status.skipped': 'スキップ',
    'video.timeline.seek_aria': '{time} へ移動（{status}）',
    'video.timeline.history_note':
      '履歴レポートには動画本体が含まれません。クリックシークには元ファイルを再読み込みしてください。',
    'video.timeline.skipped_notice':
      'コンテナメタデータで既にシグナルが検出されたため、フレーム抽出は既定でスキップされました。',
    'video.timeline.run_frames': 'フレーム検査を実行',
    'video.timeline.running_frames': 'フレームを抽出中…',
  },
  ko: {
    'video.timeline.title': '프레임 타임라인',
    'video.timeline.summary': '{total}개 샘플링 · {flagged}개 감지',
    'video.timeline.summary_clean': '{total}개 샘플링 · 이상 없음',
    'video.timeline.status.clean': '정상',
    'video.timeline.status.flagged': '감지됨',
    'video.timeline.status.skipped': '건너뜀',
    'video.timeline.seek_aria': '{time} 위치로 이동 ({status})',
    'video.timeline.history_note':
      '저장된 기록에는 동영상 원본이 없습니다. 클릭 탐색을 사용하려면 파일을 다시 열어 주세요.',
    'video.timeline.skipped_notice':
      '컨테이너 메타데이터에서 이미 신호가 감지되어 프레임 샘플링이 기본으로 건너뛰어졌습니다.',
    'video.timeline.run_frames': '프레임 검사 실행',
    'video.timeline.running_frames': '프레임 샘플링 중…',
  },
  de: {
    'video.timeline.title': 'Frame-Zeitachse',
    'video.timeline.summary': '{total} geprüft · {flagged} auffällig',
    'video.timeline.summary_clean': '{total} geprüft · alle unauffällig',
    'video.timeline.status.clean': 'Unauffällig',
    'video.timeline.status.flagged': 'Auffällig',
    'video.timeline.status.skipped': 'Übersprungen',
    'video.timeline.seek_aria': 'Zu {time} springen ({status})',
    'video.timeline.history_note':
      'Gespeicherter Verlauf — öffnen Sie die Videodatei erneut, um per Klick zu springen.',
    'video.timeline.skipped_notice':
      'Die Frame-Analyse wurde standardmäßig übersprungen, da Container-Metadaten bereits Signale geliefert haben.',
    'video.timeline.run_frames': 'Frame-Prüfung starten',
    'video.timeline.running_frames': 'Frames werden geprüft…',
  },
  fr: {
    'video.timeline.title': 'Chronologie des images',
    'video.timeline.summary': '{total} échantillonnées · {flagged} signalées',
    'video.timeline.summary_clean': '{total} échantillonnées · rien à signaler',
    'video.timeline.status.clean': 'RAS',
    'video.timeline.status.flagged': 'Signalé',
    'video.timeline.status.skipped': 'Ignoré',
    'video.timeline.seek_aria': 'Aller à {time} ({status})',
    'video.timeline.history_note':
      'Rapport enregistré — rouvrez la vidéo pour activer la lecture par clic.',
    'video.timeline.skipped_notice':
      'L’échantillonnage des images a été ignoré par défaut car les métadonnées du conteneur ont déjà produit des signaux.',
    'video.timeline.run_frames': 'Lancer l’analyse des images',
    'video.timeline.running_frames': 'Échantillonnage des images…',
  },
  es: {
    'video.timeline.title': 'Línea de tiempo de fotogramas',
    'video.timeline.summary': '{total} muestreados · {flagged} marcados',
    'video.timeline.summary_clean': '{total} muestreados · sin señales',
    'video.timeline.status.clean': 'Limpio',
    'video.timeline.status.flagged': 'Marcado',
    'video.timeline.status.skipped': 'Omitido',
    'video.timeline.seek_aria': 'Ir a {time} ({status})',
    'video.timeline.history_note':
      'Informe del historial — vuelve a abrir el vídeo para activar el salto con clic.',
    'video.timeline.skipped_notice':
      'El muestreo de fotogramas se omitió por defecto porque los metadatos del contenedor ya detectaron señales.',
    'video.timeline.run_frames': 'Analizar fotogramas',
    'video.timeline.running_frames': 'Muestreando fotogramas…',
  },
  'pt-BR': {
    'video.timeline.title': 'Linha do tempo de quadros',
    'video.timeline.summary': '{total} amostrados · {flagged} sinalizados',
    'video.timeline.summary_clean': '{total} amostrados · todos limpos',
    'video.timeline.status.clean': 'Limpo',
    'video.timeline.status.flagged': 'Sinalizado',
    'video.timeline.status.skipped': 'Ignorado',
    'video.timeline.seek_aria': 'Ir para {time} ({status})',
    'video.timeline.history_note':
      'Relatório salvo no histórico — reabra o vídeo para ativar o clique para avançar.',
    'video.timeline.skipped_notice':
      'A amostragem de quadros foi ignorada por padrão porque os metadados do contêiner já encontraram sinais.',
    'video.timeline.run_frames': 'Analisar quadros',
    'video.timeline.running_frames': 'Amostrando quadros…',
  },
};
for (const [lang, labels] of Object.entries(FRAME_TIMELINE_LABELS)) {
  if (translations[lang]) Object.assign(translations[lang], labels);
}

function singleLangPageLang() {
  if (document.body?.dataset.singleLang !== 'true') return null;
  const declaredLang = document.documentElement.lang;
  return SUPPORTED_LANGS.includes(declaredLang) ? declaredLang : null;
}

// ─── Language detection ──────────────────────────────────────────
function detectLang() {
  const declaredSingleLang = singleLangPageLang();
  if (declaredSingleLang) return declaredSingleLang;

  const urlLang = langFromPathname();
  if (urlLang) return urlLang;

  // 如果 URL 里没有语言前缀，说明访问的是主站默认的简体中文页面
  // 必须强制返回默认语言 'zh-CN'，防止客户端 JS 将无前缀的根目录页面改写为其他语言而导致 Googlebot 报重定向或内容不一致错误
  return 'zh-CN';
}

let currentLang = detectLang();

// ─── Public API ──────────────────────────────────────────────────
export function t(key) {
  return (
    translations[currentLang]?.[key] ??
    translations['en']?.[key] ??
    translations['zh-CN']?.[key] ??
    key
  );
}

export function getCurrentLang() {
  return currentLang;
}

export function getSupportedLangs() {
  return SUPPORTED_LANGS;
}

export function setLang(lang, options = {}) {
  if (!translations[lang]) return;
  currentLang = lang;
  localStorage.setItem('lang', lang);

  if (options.navigate === true) {
    const nextPath = withLangInPathname(window.location.pathname, lang);
    const nextUrl = `${nextPath}${window.location.search}${window.location.hash}`;
    if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.location.assign(nextUrl);
      return;
    }
  }

  applyI18n();
  document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
}

export function applyI18n() {
  const declaredSingleLang = singleLangPageLang();
  if (declaredSingleLang) {
    currentLang = declaredSingleLang;
  } else {
    const urlLang = langFromPathname();
    if (urlLang && urlLang !== currentLang) {
      currentLang = urlLang;
      localStorage.setItem('lang', urlLang);
    }
  }

  document.documentElement.lang = currentLang;

  if (document.body?.dataset.i18nPage === 'home' && currentLang !== SERVER_LANG) {
    document.title = t('page.title');
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', t('page.description'));
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', t('page.title'));
    document
      .querySelector('meta[property="og:description"]')
      ?.setAttribute('content', t('page.description'));
  }

  document
    .querySelector('meta[property="og:locale"]')
    ?.setAttribute('content', OG_LOCALE[currentLang] || 'en_US');

  // text content
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  // html content
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  // placeholder & aria-label attributes
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  });

  // sync language disclosure control
  const langBtn = document.getElementById('lang-switch');
  const langMenu = document.getElementById('lang-menu');
  if (langBtn) {
    langBtn.dataset.currentLang = currentLang;
  }
  if (langMenu) {
    let activeLabel = '';
    langMenu.querySelectorAll('a[lang]').forEach((link) => {
      const isCurrent = link.getAttribute('lang') === currentLang;
      if (isCurrent) {
        link.setAttribute('aria-current', 'true');
        activeLabel = link.textContent?.trim() || '';
      } else {
        link.removeAttribute('aria-current');
      }
    });
    const labelEl = langBtn?.querySelector('.lang-switch-label');
    if (labelEl && activeLabel) {
      labelEl.textContent = activeLabel;
    }
  }

  localizeInternalLinks();
}

function localizeInternalLinks() {
  if (singleLangPageLang()) return;
  const urlLang = langFromPathname();
  if (!urlLang) return;

  document.querySelectorAll('a[href^="/"]').forEach((anchor) => {
    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('//')) return;
    if (anchor.hasAttribute('data-no-localize')) return;
    const url = new URL(href, window.location.origin);
    const cleanPath = stripLangFromPathname(url.pathname);
    if (cleanPath.startsWith('/tools/') && !LOCALIZED_TOOL_LANGS.includes(urlLang)) return;
    // Research pages are English-only; a /<lang>/research/ link would 404.
    if (cleanPath.startsWith('/research/') || cleanPath === '/research') return;
    // Files such as /data/samples.json exist once; /<lang>/data/samples.json/ would 404.
    if (/\.[a-z0-9]+$/i.test(cleanPath)) return;
    anchor.setAttribute(
      'href',
      `${withLangInPathname(url.pathname, urlLang)}${url.search}${url.hash}`,
    );
  });
}
