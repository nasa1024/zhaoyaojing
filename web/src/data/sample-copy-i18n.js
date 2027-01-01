// Homepage translations of public/data/samples.json and experiments.json. They
// live here because the JSON files are public records that the browser also
// downloads. Languages and entries missing here fall back to the English record.
export const SAMPLE_COPY = {
  'zh-TW': {
    'firefly-valid-c2pa': {
      title: 'Content Credentials 有效的 Adobe Firefly 圖片',
      source: 'Content Authenticity Initiative 範例素材（contentauth/example-assets，MIT）',
      knownLimits: [
        'digitalSourceType 為 trainedAlgorithmicMedia，簽章在密碼學上有效。',
        '簽章憑證不在本引擎的信任清單內，因此結果顯示為「有效」，而不是「受信任」。',
      ],
    },
    'google-veo-c2pa-video': {
      title: '帶有效 Google C2PA 憑證的 AI 生成影片',
      source: '使用者提供的原始影片，C2PA 完整（Google 生成式 AI 來源紀錄）',
      signals: ['C2PA（Google 生成式 AI）', 'MP4 編碼工具：Google'],
      knownLimits: [
        'digitalSourceType 為 trainedAlgorithmicMedia，代表完全由 AI 生成；C2PA manifest 記錄了「Created by Google Generative AI」與隱形 SynthID 浮水印，簽章在密碼學上有效。',
        'manifest 只寫「Google Generative AI」（Veo 是 Google 的影片模型）；簽章憑證（Google LLC）不在本引擎的信任清單內，因此顯示為「有效」，而不是「受信任」。',
      ],
    },
    'openai-expired-c2pa': {
      title: 'C2PA 憑證已過期的 OpenAI 圖片',
      source: 'Content Authenticity Initiative 範例素材（contentauth/example-assets，MIT）',
      knownLimits: [
        '檔案有標示 trainedAlgorithmicMedia 的 C2PA 聲明，但簽章憑證已過期且不受信任。',
        '因此驗證失敗：來源聲明存在，但無法驗證（證據狀態 D）。',
      ],
    },
    'comfyui-sdxl-params': {
      title: '內嵌生成參數的 Stable Diffusion XL 圖片',
      source: 'ComfyUI 官方範例（comfyanonymous/ComfyUI_examples）',
      signals: ['PNG 文字區塊（prompt / workflow）'],
      knownLimits: [
        '沒有密碼學簽章，只有寫在 PNG tEXt 區塊裡的未簽章生成參數。',
        '聊天軟體、社群平台與截圖常會清掉這些區塊。',
      ],
    },
    'screenshot-no-metadata': {
      title: '沒有來源元數據的圖片',
      source: 'C2PA Rust SDK 一致性測試素材（contentauth/c2pa-rs，Apache-2.0 / MIT）',
      knownLimits: [
        '未發現來源訊號。這不能證明圖片由人類創作。',
        '證據可能在先前的轉傳過程中就被移除了。',
      ],
    },
    'plain-photograph': {
      title: '一般照片，沒有內嵌來源資訊',
      source: 'NASA（公有領域），取自 contentauth/c2pa-rs 測試素材',
      knownLimits: [
        '未偵測到 AI 或來源訊號。',
        '沒有訊號時，無法區分真實照片與證據已被清除的 AI 圖片。',
      ],
    },
    'tampered-c2pa': {
      title: 'C2PA 簽章遭竄改（內容雜湊不符）',
      platform: 'C2PA 測試樣本（遭竄改）',
      source: 'C2PA Rust SDK 一致性測試素材（contentauth/c2pa-rs，Apache-2.0 / MIT）',
      knownLimits: [
        '檔案有 C2PA manifest，但內容雜湊不符（assertion.dataHash.mismatch），憑證也不受信任。',
        '因此來源聲明無效（證據狀態 D）。',
      ],
    },
  },
  ja: {
    'firefly-valid-c2pa': {
      title: '有効なContent Credentialsを持つAdobe Firefly画像',
      source: 'Content Authenticity Initiativeのサンプル素材（contentauth/example-assets、MIT）',
      knownLimits: [
        'digitalSourceTypeはtrainedAlgorithmicMediaで、署名は暗号学的に有効です。',
        '署名証明書はこのエンジンの信頼リストにないため、「信頼済み」ではなく「有効」と表示します。',
      ],
    },
    'google-veo-c2pa-video': {
      title: '有効なGoogleのC2PA認証情報を持つAI生成動画',
      source: 'ユーザー提供の元動画。C2PAが完全に残っている（Google生成AIの来歴）',
      signals: ['C2PA（Google生成AI）', 'MP4のエンコードツール：Google'],
      knownLimits: [
        'digitalSourceTypeはtrainedAlgorithmicMedia（全体がAI生成）。C2PAマニフェストには「Created by Google Generative AI」と見えないSynthID透かしの記載があり、署名は暗号学的に有効です。',
        'マニフェストの記載は「Google Generative AI」です（VeoはGoogleの動画モデル）。署名証明書（Google LLC）はこのエンジンの信頼リストにないため、「信頼済み」ではなく「有効」と表示します。',
      ],
    },
    'openai-expired-c2pa': {
      title: 'C2PA証明書の期限が切れたOpenAI画像',
      source: 'Content Authenticity Initiativeのサンプル素材（contentauth/example-assets、MIT）',
      knownLimits: [
        'trainedAlgorithmicMediaと記したC2PAの主張はありますが、署名証明書は期限切れで、信頼もされていません。',
        'そのため検証は失敗します。来歴の主張はあるものの、確認できません（証拠状態D）。',
      ],
    },
    'comfyui-sdxl-params': {
      title: '生成パラメータが埋め込まれたStable Diffusion XL画像',
      source: 'ComfyUI公式サンプル（comfyanonymous/ComfyUI_examples）',
      signals: ['PNGテキストチャンク（prompt / workflow）'],
      knownLimits: [
        '暗号署名はなく、PNGのtEXtチャンクに署名なしの生成パラメータがあるだけです。',
        'チャットアプリ、SNS、スクリーンショットでは、こうしたチャンクはよく失われます。',
      ],
    },
    'screenshot-no-metadata': {
      title: '来歴メタデータのない画像',
      source: 'C2PA Rust SDKの適合性テスト素材（contentauth/c2pa-rs、Apache-2.0 / MIT）',
      knownLimits: [
        '出所シグナルは見つかりませんでした。人が作った証明にはなりません。',
        '配布の途中で証拠が削除された可能性があります。',
      ],
    },
    'plain-photograph': {
      title: '来歴情報のない普通の写真',
      source: 'NASA（パブリックドメイン）、contentauth/c2pa-rsのテスト素材より',
      knownLimits: [
        'AIや来歴のシグナルは検出されませんでした。',
        'シグナルがないだけでは、本物の写真と、証拠を削除されたAI画像を区別できません。',
      ],
    },
    'tampered-c2pa': {
      title: '改ざんされたC2PA署名（コンテンツハッシュの不一致）',
      platform: 'C2PAテストサンプル（改ざん）',
      source: 'C2PA Rust SDKの適合性テスト素材（contentauth/c2pa-rs、Apache-2.0 / MIT）',
      knownLimits: [
        'C2PAマニフェストはありますが、ハッシュが一致せず（assertion.dataHash.mismatch）、証明書も信頼されていません。',
        'そのため来歴の主張は無効です（証拠状態D）。',
      ],
    },
  },
  ko: {
    'firefly-valid-c2pa': {
      title: 'Content Credentials가 유효한 Adobe Firefly 이미지',
      source: 'Content Authenticity Initiative 예제 자료(contentauth/example-assets, MIT)',
      knownLimits: [
        'digitalSourceType이 trainedAlgorithmicMedia이며, 서명은 암호학적으로 유효합니다.',
        '서명 인증서가 이 엔진의 신뢰 목록에 없으므로 "신뢰됨"이 아니라 "유효"로 표시됩니다.',
      ],
    },
    'google-veo-c2pa-video': {
      title: '유효한 Google C2PA 자격증명이 있는 AI 생성 영상',
      source: '사용자가 제공한 원본 영상, C2PA가 온전함(Google 생성형 AI 출처 기록)',
      signals: ['C2PA(Google 생성형 AI)', 'MP4 인코딩 도구: Google'],
      knownLimits: [
        'digitalSourceType이 trainedAlgorithmicMedia로, 전체가 AI로 생성되었습니다. C2PA 매니페스트에 "Created by Google Generative AI"와 보이지 않는 SynthID 워터마크가 기록되어 있고, 서명은 암호학적으로 유효합니다.',
        '매니페스트에는 "Google Generative AI"라고만 적혀 있습니다(Veo는 Google의 영상 모델). 서명 인증서(Google LLC)가 이 엔진의 신뢰 목록에 없으므로 "신뢰됨"이 아니라 "유효"로 표시됩니다.',
      ],
    },
    'openai-expired-c2pa': {
      title: 'C2PA 인증서가 만료된 OpenAI 이미지',
      source: 'Content Authenticity Initiative 예제 자료(contentauth/example-assets, MIT)',
      knownLimits: [
        'trainedAlgorithmicMedia로 표시된 C2PA 주장이 있지만, 서명 인증서가 만료되었고 신뢰되지도 않습니다.',
        '따라서 검증에 실패합니다. 출처 주장은 있지만 확인할 수 없습니다(증거 상태 D).',
      ],
    },
    'comfyui-sdxl-params': {
      title: '생성 파라미터가 포함된 Stable Diffusion XL 이미지',
      source: 'ComfyUI 공식 예제(comfyanonymous/ComfyUI_examples)',
      signals: ['PNG 텍스트 청크(prompt / workflow)'],
      knownLimits: [
        '암호 서명은 없고, PNG tEXt 청크에 서명되지 않은 생성 파라미터만 있습니다.',
        '채팅 앱, 소셜 플랫폼, 스크린샷에서는 이런 청크가 흔히 사라집니다.',
      ],
    },
    'screenshot-no-metadata': {
      title: '출처 메타데이터가 없는 이미지',
      source: 'C2PA Rust SDK 적합성 테스트 자료(contentauth/c2pa-rs, Apache-2.0 / MIT)',
      knownLimits: [
        '출처 신호를 찾지 못했습니다. 사람이 만들었다는 증거는 아닙니다.',
        '파일이 전달되는 과정에서 증거가 이미 제거되었을 수 있습니다.',
      ],
    },
    'plain-photograph': {
      title: '출처 정보가 없는 일반 사진',
      source: 'NASA(퍼블릭 도메인), contentauth/c2pa-rs 테스트 자료',
      knownLimits: [
        'AI 또는 출처 신호가 감지되지 않았습니다.',
        '신호가 없다는 것만으로는 실제 사진과 증거가 지워진 AI 이미지를 구분할 수 없습니다.',
      ],
    },
    'tampered-c2pa': {
      title: '변조된 C2PA 서명(콘텐츠 해시 불일치)',
      platform: 'C2PA 테스트 샘플(변조됨)',
      source: 'C2PA Rust SDK 적합성 테스트 자료(contentauth/c2pa-rs, Apache-2.0 / MIT)',
      knownLimits: [
        'C2PA 매니페스트가 있지만 해시가 일치하지 않고(assertion.dataHash.mismatch) 인증서도 신뢰되지 않습니다.',
        '따라서 출처 주장은 무효입니다(증거 상태 D).',
      ],
    },
  },
  de: {
    'firefly-valid-c2pa': {
      title: 'Adobe-Firefly-Bild mit gültigen Content Credentials',
      source:
        'Beispieldateien der Content Authenticity Initiative (contentauth/example-assets, MIT)',
      knownLimits: [
        'digitalSourceType ist trainedAlgorithmicMedia, die Signatur ist kryptografisch gültig.',
        'Das Signaturzertifikat steht nicht in der Vertrauensliste dieser Engine. Deshalb lautet das Ergebnis „gültig“ und nicht „vertrauenswürdig“.',
      ],
    },
    'google-veo-c2pa-video': {
      title: 'KI-generiertes Video mit gültigen C2PA-Nachweisen von Google',
      source:
        'Von Nutzern bereitgestelltes Originalvideo mit vollständigem C2PA (Herkunftsnachweis für generative KI von Google)',
      signals: ['C2PA (Google Generative AI)', 'MP4-Encoder: Google'],
      knownLimits: [
        'digitalSourceType ist trainedAlgorithmicMedia (vollständig KI-generiert). Das C2PA-Manifest nennt „Created by Google Generative AI“ und ein unsichtbares SynthID-Wasserzeichen, die Signatur ist kryptografisch gültig.',
        'Das Manifest nennt „Google Generative AI“ (Veo ist das Videomodell von Google). Das Signaturzertifikat (Google LLC) steht nicht in der Vertrauensliste dieser Engine. Deshalb lautet das Ergebnis „gültig“ und nicht „vertrauenswürdig“.',
      ],
    },
    'openai-expired-c2pa': {
      title: 'OpenAI-Bild mit abgelaufenem C2PA-Zertifikat',
      source:
        'Beispieldateien der Content Authenticity Initiative (contentauth/example-assets, MIT)',
      knownLimits: [
        'Eine C2PA-Angabe mit trainedAlgorithmicMedia ist vorhanden, das Signaturzertifikat ist aber abgelaufen und nicht vertrauenswürdig.',
        'Die Prüfung schlägt deshalb fehl: Die Herkunftsangabe existiert, lässt sich aber nicht bestätigen (Evidenzstufe D).',
      ],
    },
    'comfyui-sdxl-params': {
      title: 'Stable-Diffusion-XL-Bild mit eingebetteten Generierungsparametern',
      source: 'Offizielle ComfyUI-Beispiele (comfyanonymous/ComfyUI_examples)',
      signals: ['PNG-Textblöcke (prompt / workflow)'],
      knownLimits: [
        'Keine kryptografische Signatur, nur unsignierte Generierungsparameter in PNG-tEXt-Blöcken.',
        'Chat-Apps, soziale Netzwerke und Screenshots entfernen solche Blöcke regelmäßig.',
      ],
    },
    'screenshot-no-metadata': {
      title: 'Bild ohne Herkunftsmetadaten',
      source: 'Konformitätsdateien des C2PA Rust SDK (contentauth/c2pa-rs, Apache-2.0 / MIT)',
      knownLimits: [
        'Keine Herkunftssignale gefunden. Das beweist nicht, dass ein Mensch das Bild gemacht hat.',
        'Die Nachweise können schon früher bei der Weitergabe entfernt worden sein.',
      ],
    },
    'plain-photograph': {
      title: 'Gewöhnliches Foto ohne eingebettete Herkunftsdaten',
      source: 'NASA (gemeinfrei), aus den Testdateien von contentauth/c2pa-rs',
      knownLimits: [
        'Keine KI- oder Herkunftssignale erkannt.',
        'Fehlende Signale unterscheiden kein echtes Foto von einem KI-Bild, dessen Nachweise entfernt wurden.',
      ],
    },
    'tampered-c2pa': {
      title: 'Manipulierte C2PA-Signatur (Inhalts-Hash stimmt nicht)',
      platform: 'C2PA-Testdatei (manipuliert)',
      source: 'Konformitätsdateien des C2PA Rust SDK (contentauth/c2pa-rs, Apache-2.0 / MIT)',
      knownLimits: [
        'Ein C2PA-Manifest ist vorhanden, aber der Hash passt nicht zur Datei (assertion.dataHash.mismatch), und das Zertifikat ist nicht vertrauenswürdig.',
        'Die Herkunftsangabe ist deshalb ungültig (Evidenzstufe D).',
      ],
    },
  },
};

export const EXPERIMENT_COPY = {
  'zh-TW': {
    'firefly-jpeg-2026-06': {
      mainFindings:
        'C2PA Content Credentials 有效，digitalSourceType 為 trainedAlgorithmicMedia；簽章在密碼學上有效，但簽章憑證不在瀏覽器版的信任清單內。',
    },
    'openai-png-2026-06': {
      mainFindings:
        '檔案有 C2PA 聲明（trainedAlgorithmicMedia），但簽章憑證已過期，驗證結果為無效：來源聲明無法驗證。',
    },
    'comfyui-sdxl-png-2026-06': {
      mainFindings:
        '沒有 C2PA 簽章。PNG tEXt 的 prompt 與 workflow 區塊保存了完整的生成節點圖；因為未簽章，檢測器以低信賴度標示為 AI 相關元數據。',
    },
    'c2pa-conformance-images-2026-06': {
      platform: 'C2PA 一致性測試圖片',
      mainFindings:
        '沒有 manifest 的圖片顯示為未簽章（無來源資訊）；刻意竄改的 manifest 以 assertion.dataHash.mismatch 驗證失敗，顯示為無效。',
    },
    'c2pa-signed-mp4-2026-06': {
      platform: '帶 C2PA 簽章的 MP4（一般內容）',
      mainFindings:
        'BMFF C2PA manifest 驗證通過（一般 CreativeWork，並非 AI）。檢測器顯示了 C2PA 訊號；AI 工具名稱比對則在 manifest 位元組中誤中一次，已記錄為限制。',
    },
  },
  ja: {
    'firefly-jpeg-2026-06': {
      mainFindings:
        '有効なC2PA Content Credentialsがあり、digitalSourceTypeはtrainedAlgorithmicMedia。署名は暗号学的に有効ですが、署名証明書はブラウザ版の信頼リストにありません。',
    },
    'openai-png-2026-06': {
      mainFindings:
        'C2PAの主張（trainedAlgorithmicMedia）はありますが、署名証明書が期限切れのため検証結果は無効です。来歴の主張は確認できません。',
    },
    'comfyui-sdxl-png-2026-06': {
      mainFindings:
        'C2PA署名はありません。PNG tEXtのpromptとworkflowチャンクに生成グラフ全体が残っています。署名がないため、AI関連メタデータとして低い信頼度で表示します。',
    },
    'c2pa-conformance-images-2026-06': {
      platform: 'C2PA適合性テスト画像',
      mainFindings:
        'マニフェストのない画像は未署名（来歴なし）と表示され、意図的に改ざんしたマニフェストはassertion.dataHash.mismatchで失敗し、無効と表示されます。',
    },
    'c2pa-signed-mp4-2026-06': {
      platform: 'C2PA署名付きMP4（一般コンテンツ）',
      mainFindings:
        'BMFFのC2PAマニフェストは検証に成功（一般的なCreativeWorkで、AIではない）。C2PAシグナルは表示されますが、AIツール名の照合がマニフェストのバイト列に誤って一致したため、制限事項として記録しています。',
    },
  },
  ko: {
    'firefly-jpeg-2026-06': {
      mainFindings:
        '유효한 C2PA Content Credentials가 있고 digitalSourceType은 trainedAlgorithmicMedia입니다. 서명은 암호학적으로 유효하지만, 서명 인증서는 브라우저 버전의 신뢰 목록에 없습니다.',
    },
    'openai-png-2026-06': {
      mainFindings:
        'C2PA 주장(trainedAlgorithmicMedia)이 있지만 서명 인증서가 만료되어 검증 결과는 무효입니다. 출처 주장을 확인할 수 없습니다.',
    },
    'comfyui-sdxl-png-2026-06': {
      mainFindings:
        'C2PA 서명이 없습니다. PNG tEXt의 prompt와 workflow 청크에 전체 생성 그래프가 남아 있으며, 서명이 없으므로 AI 관련 메타데이터를 낮은 신뢰도로 표시합니다.',
    },
    'c2pa-conformance-images-2026-06': {
      platform: 'C2PA 적합성 테스트 이미지',
      mainFindings:
        '매니페스트가 없는 이미지는 서명 없음(출처 정보 없음)으로 표시되고, 일부러 변조한 매니페스트는 assertion.dataHash.mismatch로 실패해 무효로 표시됩니다.',
    },
    'c2pa-signed-mp4-2026-06': {
      platform: 'C2PA 서명 MP4(일반 콘텐츠)',
      mainFindings:
        'BMFF C2PA 매니페스트 검증에 성공했습니다(일반 CreativeWork이며 AI가 아님). C2PA 신호는 표시되지만, AI 도구 이름 대조가 매니페스트 바이트에 잘못 일치해 한계로 기록했습니다.',
    },
  },
  de: {
    'firefly-jpeg-2026-06': {
      mainFindings:
        'Gültige C2PA Content Credentials mit digitalSourceType trainedAlgorithmicMedia. Die Signatur ist kryptografisch gültig, das Signaturzertifikat steht aber nicht in der Vertrauensliste der Browser-Version.',
    },
    'openai-png-2026-06': {
      mainFindings:
        'Eine C2PA-Angabe (trainedAlgorithmicMedia) ist vorhanden, das Signaturzertifikat ist aber abgelaufen. Die Prüfung ergibt „ungültig“: Die Herkunftsangabe lässt sich nicht bestätigen.',
    },
    'comfyui-sdxl-png-2026-06': {
      mainFindings:
        'Keine C2PA-Signatur. Die PNG-tEXt-Blöcke prompt und workflow enthalten den vollständigen Generierungsgraphen. Weil sie unsigniert sind, meldet der Detektor KI-Metadaten mit niedriger Sicherheit.',
    },
    'c2pa-conformance-images-2026-06': {
      platform: 'C2PA-Konformitätsbilder',
      mainFindings:
        'Ein Bild ohne Manifest gilt als unsigniert (keine Herkunftsdaten). Ein absichtlich manipuliertes Manifest scheitert mit assertion.dataHash.mismatch und gilt als ungültig.',
    },
    'c2pa-signed-mp4-2026-06': {
      platform: 'C2PA-signiertes MP4 (allgemein)',
      mainFindings:
        'Ein BMFF-C2PA-Manifest wird erfolgreich geprüft (allgemeines CreativeWork, keine KI). Der Detektor zeigt das C2PA-Signal. Die Suche nach KI-Toolnamen traf fälschlich auf Bytes im Manifest, das ist als Einschränkung vermerkt.',
    },
  },
};
