// The WASM engine reports its findings as Simplified Chinese sentences. Visitors
// on every other locale used to see those sentences verbatim, so translate them
// here before a report is rendered, copied or saved. Unknown messages (for
// example from a newer engine build) pass through unchanged.

const LOCALES = ['en', 'zh-TW', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR'];

const table = (...rows) => Object.fromEntries(LOCALES.map((lang, index) => [lang, rows[index]]));

const LIMITATIONS = [
  [
    '这不是万能 AI 鉴定器，只基于元数据、水印和启发式信号判断。',
    table(
      'This is not a universal AI detector. It relies only on metadata, watermarks and heuristic signals.',
      '這不是萬能的 AI 鑑定器，只依據 metadata、浮水印和啟發式訊號判斷。',
      '万能なAI判定器ではありません。メタデータ、透かし、ヒューリスティックなシグナルだけを根拠にします。',
      '만능 AI 판별기가 아닙니다. 메타데이터, 워터마크, 휴리스틱 신호만 근거로 삼습니다.',
      'Kein universeller KI-Detektor: Das Ergebnis stützt sich nur auf Metadaten, Wasserzeichen und heuristische Signale.',
      'Ce n’est pas un détecteur d’IA universel : il s’appuie uniquement sur les métadonnées, les filigranes et des indices heuristiques.',
      'No es un detector de IA universal: solo se basa en metadatos, marcas de agua y señales heurísticas.',
      'Não é um detector universal de IA: ele se baseia apenas em metadados, marcas d’água e sinais heurísticos.',
    ),
  ],
  [
    '如果文件经过平台压缩、截图、转存、转码或清洗元数据，很多信号会消失。',
    table(
      'Platform compression, screenshots, re-saving, transcoding or metadata cleaning can remove many signals.',
      '檔案經過平台壓縮、截圖、另存、轉檔或清除 metadata 後，許多訊號會消失。',
      'SNSの圧縮、スクリーンショット、再保存、再エンコード、メタデータ削除を経ると、多くのシグナルが消えます。',
      '플랫폼 압축, 스크린샷, 재저장, 트랜스코딩, 메타데이터 정리를 거치면 많은 신호가 사라집니다.',
      'Plattform-Kompression, Screenshots, erneutes Speichern, Transcoding oder das Bereinigen von Metadaten entfernen viele Signale.',
      'La compression des plateformes, les captures d’écran, le réenregistrement, le transcodage ou le nettoyage des métadonnées font disparaître beaucoup de signaux.',
      'La compresión de las plataformas, las capturas de pantalla, volver a guardar, la transcodificación o la limpieza de metadatos eliminan muchas señales.',
      'A compressão das plataformas, capturas de tela, novo salvamento, transcodificação ou limpeza de metadados removem muitos sinais.',
    ),
  ],
  [
    '浏览器版会基于内置的 C2PA Trust List 快照（2026-12-21）在本地离线校验签名与签发者信任链（不联网查 OCSP/吊销状态）；声明内容由签发者自己填写。',
    table(
      'The browser version verifies C2PA signatures and signer trust locally against a bundled C2PA Trust List snapshot (2026-12-21) with no network or OCSP revocation checks. The signer writes the claims.',
      '瀏覽器版會依據內建的 C2PA Trust List 快照（2026-12-21）在本機離線驗證簽章與簽署者信任鏈（不連網查詢 OCSP／撤銷狀態）；聲明內容由簽署者自行填寫。',
      'ブラウザ版は内蔵の C2PA Trust List スナップショット（2026-12-21）を使って署名と署名者の信頼チェーンをローカルでオフライン検証します（ネットワーク接続や OCSP 失効確認は行いません）。記載内容は署名者自身が書いたものです。',
      '브라우저 버전은 내장된 C2PA Trust List 스냅샷(2026-12-21)을 기준으로 서명과 서명자 신뢰 체인을 로컬에서 오프라인 검증합니다(네트워크 또는 OCSP 해지 확인 없음). 선언 내용은 서명자가 직접 작성한 것입니다.',
      'Die Browser-Version prüft C2PA-Signaturen und die Vertrauenskette des Unterzeichners lokal offline anhand eines eingebetteten C2PA-Trust-List-Snapshots (2026-12-21), ohne Netzwerk- oder OCSP-Widerrufsprüfung. Die Angaben stammen vom Unterzeichner selbst.',
      'La version navigateur vérifie localement et hors ligne les signatures C2PA et la chaîne de confiance du signataire via un instantané intégré de la C2PA Trust List (2026-12-21), sans requête réseau ni contrôle OCSP. Les déclarations sont rédigées par le signataire.',
      'La versión del navegador verifica localmente y sin conexión las firmas C2PA y la cadena de confianza del firmante usando una instantánea integrada de la C2PA Trust List (2026-12-21), sin consultas de red ni OCSP. Las declaraciones las escribe el propio firmante.',
      'A versão do navegador verifica localmente e offline as assinaturas C2PA e a cadeia de confiança do signatário usando um snapshot integrado da C2PA Trust List (2026-12-21), sem consultas de rede ou OCSP. As declarações são escritas pelo próprio signatário.',
    ),
  ],
  [
    '浏览器版会校验 C2PA 签名，但没有内置信任列表，无法确认签发者身份；声明内容由签发者自己填写。',
    table(
      'The browser version checks C2PA signatures but ships no trust list, so it cannot confirm who the signer is. The signer writes the claims.',
      '瀏覽器版會驗證 C2PA 簽章，但沒有內建信任清單，無法確認簽署者身分；聲明內容由簽署者自行填寫。',
      'ブラウザ版は C2PA 署名を検証しますが、信頼リストを内蔵していないため、署名者が誰かは確認できません。記載内容は署名者自身が書いたものです。',
      '브라우저 버전은 C2PA 서명을 검증하지만 신뢰 목록이 없어 서명자가 누구인지는 확인할 수 없습니다. 선언 내용은 서명자가 직접 작성한 것입니다.',
      'Die Browser-Version prüft C2PA-Signaturen, enthält aber keine Vertrauensliste und kann die Identität des Unterzeichners nicht bestätigen. Die Angaben stammen vom Unterzeichner selbst.',
      'La version navigateur vérifie les signatures C2PA, mais n’intègre aucune liste de confiance et ne peut donc pas confirmer l’identité du signataire. Les déclarations sont rédigées par le signataire.',
      'La versión del navegador verifica las firmas C2PA, pero no incluye una lista de confianza, así que no puede confirmar quién es el firmante. Las declaraciones las escribe el propio firmante.',
      'A versão do navegador verifica as assinaturas C2PA, mas não inclui uma lista de confiança e por isso não confirma quem é o signatário. As declarações são escritas pelo próprio signatário.',
    ),
  ],
  [
    '未检测到 AI 信号，不等于文件一定不是 AI 生成。',
    table(
      'No AI signal found does not mean the file is not AI-generated.',
      '未偵測到 AI 訊號，不代表檔案一定不是 AI 生成。',
      'AIのシグナルが見つからなくても、AI生成ではないとは限りません。',
      'AI 신호가 없다고 해서 AI 생성물이 아니라는 뜻은 아닙니다.',
      'Kein KI-Signal bedeutet nicht, dass die Datei nicht KI-generiert ist.',
      'L’absence de signal IA ne signifie pas que le fichier n’a pas été généré par IA.',
      'Que no haya señales de IA no significa que el archivo no se haya generado con IA.',
      'A ausência de sinal de IA não significa que o arquivo não foi gerado por IA.',
    ),
  ],
  [
    '当前仅支持检测上方列出的平台/工具相关来源信号，不应外推到所有生成模型。',
    table(
      'Only origin signals from the listed platforms and tools are covered. Do not extend the result to every generative model.',
      '目前只涵蓋所列平台／工具的來源訊號，不應外推到所有生成模型。',
      '対象は掲載しているプラットフォームやツールの出所シグナルだけです。すべての生成モデルに当てはめないでください。',
      '목록에 있는 플랫폼과 도구의 출처 신호만 확인합니다. 모든 생성 모델로 확대 해석하지 마세요.',
      'Erfasst werden nur Herkunftssignale der aufgeführten Plattformen und Tools. Das Ergebnis gilt nicht für alle generativen Modelle.',
      'Seuls les signaux d’origine des plateformes et outils listés sont couverts. N’étendez pas le résultat à tous les modèles génératifs.',
      'Solo se cubren las señales de origen de las plataformas y herramientas indicadas. No extiendas el resultado a todos los modelos generativos.',
      'Só são cobertos os sinais de origem das plataformas e ferramentas listadas. Não estenda o resultado a todos os modelos generativos.',
    ),
  ],
  [
    '视频帧分析会抽样少量帧，结果可能受浏览器内转码、抽帧和文件大小影响。',
    table(
      'Video frame analysis samples only a few frames. In-browser decoding, frame extraction and file size can affect the result.',
      '影片影格分析只抽樣少量影格，結果可能受瀏覽器解碼、抽格方式和檔案大小影響。',
      '動画のフレーム解析は少数のフレームを抽出するだけです。ブラウザ内のデコード、抽出方法、ファイルサイズが結果に影響することがあります。',
      '영상 프레임 분석은 일부 프레임만 추출합니다. 브라우저 내 디코딩, 프레임 추출, 파일 크기가 결과에 영향을 줄 수 있습니다.',
      'Die Frame-Analyse prüft nur wenige Stichproben. Dekodierung im Browser, Frame-Auswahl und Dateigröße können das Ergebnis beeinflussen.',
      'L’analyse vidéo n’échantillonne que quelques images. Le décodage dans le navigateur, l’extraction et la taille du fichier peuvent influer sur le résultat.',
      'El análisis de fotogramas solo toma unas pocas muestras. La decodificación en el navegador, la extracción y el tamaño del archivo pueden influir en el resultado.',
      'A análise de quadros usa apenas algumas amostras. A decodificação no navegador, a extração e o tamanho do arquivo podem afetar o resultado.',
    ),
  ],
  [
    '视频帧分析只检查抽样帧，不代表逐帧完整检测。',
    table(
      'Only sampled frames were checked, not every frame of the video.',
      '只檢查了抽樣影格，並非逐格完整檢測。',
      '確認したのは抽出したフレームだけで、全フレームの検査ではありません。',
      '추출한 일부 프레임만 확인했으며 모든 프레임을 검사한 것은 아닙니다.',
      'Geprüft wurden nur Stichproben-Frames, nicht jedes Einzelbild des Videos.',
      'Seules des images échantillonnées ont été vérifiées, pas chaque image de la vidéo.',
      'Solo se revisaron fotogramas de muestra, no todos los del video.',
      'Só foram verificados quadros de amostra, não todos os quadros do vídeo.',
    ),
  ],
  [
    '浏览器端帧分析可能受转码、缩放和抽帧质量影响。',
    table(
      'In-browser frame analysis can be affected by transcoding, scaling and extraction quality.',
      '瀏覽器端影格分析可能受轉檔、縮放和抽格品質影響。',
      'ブラウザ内のフレーム解析は、再エンコード、拡大縮小、抽出品質の影響を受けることがあります。',
      '브라우저 프레임 분석은 트랜스코딩, 크기 조정, 추출 품질의 영향을 받을 수 있습니다.',
      'Die Frame-Analyse im Browser kann durch Transcoding, Skalierung und Extraktionsqualität beeinflusst werden.',
      'L’analyse d’images dans le navigateur peut être affectée par le transcodage, la mise à l’échelle et la qualité d’extraction.',
      'El análisis de fotogramas en el navegador puede verse afectado por la transcodificación, el escalado y la calidad de extracción.',
      'A análise de quadros no navegador pode ser afetada por transcodificação, redimensionamento e qualidade da extração.',
    ),
  ],
  [
    '音频频谱 FFT 分析仅适用于未压缩的 16-bit PCM WAV 文件，不适用于 MP3 或 M4A 压缩音频。',
    table(
      'Spectral FFT analysis applies only to uncompressed 16-bit PCM WAV files, not compressed MP3 or M4A audio.',
      '音訊頻譜 FFT 分析僅適用於未壓縮的 16-bit PCM WAV 檔案，不適用於 MP3 或 M4A 壓縮音訊。',
      'スペクトル FFT 解析は非圧縮の 16-bit PCM WAV ファイルのみが対象で、MP3 や M4A などの圧縮音声には適用されません。',
      '스펙트럼 FFT 분석은 무압축 16-bit PCM WAV 파일에만 적용되며 MP3나 M4A 압축 오디오에는 적용되지 않습니다.',
      'Die spektrale FFT-Analyse gilt nur für unkomprimierte 16-Bit-PCM-WAV-Dateien, nicht für komprimiertes MP3- oder M4A-Audio.',
      'L’analyse spectrale FFT s’applique uniquement aux fichiers WAV PCM 16 bits non compressés, pas aux fichiers audio compressés MP3 ou M4A.',
      'El análisis espectral FFT solo se aplica a archivos WAV PCM de 16 bits sin comprimir, no a audio comprimido MP3 o M4A.',
      'A análise espectral FFT aplica-se apenas a arquivos WAV PCM de 16 bits sem compressão, não a áudio comprimido MP3 ou M4A.',
    ),
  ],
  [
    '音频经过有损压缩、重新编码或平台转码后，C2PA、ID3、WAV RIFF 或 M4A 容器元数据可能会被移除。',
    table(
      'Lossy compression, re-encoding or platform transcoding can remove C2PA, ID3, WAV RIFF or M4A container metadata.',
      '音訊經過有損壓縮、重新編碼或平台轉檔後，C2PA、ID3、WAV RIFF 或 M4A 容器中繼資料可能會被移除。',
      '非可逆圧縮、再エンコード、プラットフォームでの変換を経ると、C2PA・ID3・WAV RIFF・M4A コンテナのメタデータが失われることがあります。',
      '손실 압축, 재인코딩 또는 플랫폼 트랜스코딩을 거치면 C2PA, ID3, WAV RIFF 또는 M4A 컨테이너 메타데이터가 제거될 수 있습니다.',
      'Verlustbehaftete Kompression, erneutes Kodieren oder Plattform-Transcoding können C2PA-, ID3-, WAV-RIFF- oder M4A-Container-Metadaten entfernen.',
      'La compression avec perte, le réencodage ou le transcodage par une plateforme peuvent supprimer les métadonnées C2PA, ID3, WAV RIFF ou M4A.',
      'La compresión con pérdida, la recodificación o la transcodificación en plataformas pueden eliminar los metadatos C2PA, ID3, WAV RIFF o M4A.',
      'A compressão com perda, recodificação ou transcodificação em plataformas pode remover metadados C2PA, ID3, WAV RIFF ou M4A.',
    ),
  ],
];

// {0}, {1} are the values captured from the engine message.
const SIGNAL_TEMPLATES = {
  source: table(
    '{0} points to an AI source: {1}',
    '{0} 指向 AI 來源：{1}',
    '{0} がAIによる生成を示しています：{1}',
    '{0}이(가) AI 출처를 가리킵니다: {1}',
    '{0} verweist auf eine KI-Quelle: {1}',
    '{0} indique une source IA : {1}',
    '{0} indica un origen de IA: {1}',
    '{0} indica uma origem de IA: {1}',
  ),
  tool: table(
    '{0} matches a known AI tool: {1}',
    '{0} 命中已知 AI 工具：{1}',
    '{0} が既知のAIツールと一致しました：{1}',
    '{0}이(가) 알려진 AI 도구와 일치합니다: {1}',
    '{0} passt zu einem bekannten KI-Tool: {1}',
    '{0} correspond à un outil IA connu : {1}',
    '{0} coincide con una herramienta de IA conocida: {1}',
    '{0} corresponde a uma ferramenta de IA conhecida: {1}',
  ),
  toolField: table(
    '{0} contains an AI tool reference.',
    '{0} 含有 AI 工具的紀錄。',
    '{0} にAIツールの記録があります。',
    '{0}에 AI 도구 기록이 있습니다.',
    '{0} enthält einen Verweis auf ein KI-Tool.',
    '{0} contient une référence à un outil IA.',
    '{0} contiene una referencia a una herramienta de IA.',
    '{0} contém uma referência a uma ferramenta de IA.',
  ),
  fileName: table(
    'The file name matches a known AI tool pattern: {0}',
    '檔名命中已知 AI 工具的命名模式：{0}',
    'ファイル名が既知のAIツールの命名パターンと一致しました：{0}',
    '파일 이름이 알려진 AI 도구의 패턴과 일치합니다: {0}',
    'Der Dateiname passt zum Muster eines bekannten KI-Tools: {0}',
    'Le nom du fichier correspond au modèle d’un outil IA connu : {0}',
    'El nombre del archivo coincide con el patrón de una herramienta de IA conocida: {0}',
    'O nome do arquivo corresponde ao padrão de uma ferramenta de IA conhecida: {0}',
  ),
  c2paModel: table(
    'Model or version declared in the C2PA manifest: {0}',
    'C2PA manifest 聲明的模型或版本：{0}',
    'C2PA マニフェストに記載されたモデルまたはバージョン：{0}',
    'C2PA 매니페스트에 선언된 모델 또는 버전: {0}',
    'Im C2PA-Manifest angegebenes Modell oder angegebene Version: {0}',
    'Modèle ou version déclaré dans le manifeste C2PA : {0}',
    'Modelo o versión declarado en el manifiesto C2PA: {0}',
    'Modelo ou versão declarado no manifesto C2PA: {0}',
  ),
  c2paService: table(
    'Generation service declared in the C2PA manifest: {0}',
    'C2PA manifest 聲明的生成服務：{0}',
    'C2PA マニフェストに記載された生成サービス：{0}',
    'C2PA 매니페스트에 선언된 생성 서비스: {0}',
    'Im C2PA-Manifest angegebener Generierungsdienst: {0}',
    'Service de génération déclaré dans le manifeste C2PA : {0}',
    'Servicio de generación declarado en el manifiesto C2PA: {0}',
    'Serviço de geração declarado no manifesto C2PA: {0}',
  ),
  c2paUnparsed: table(
    'The C2PA data could not be parsed, but it contains an AI source marker: {0}',
    'C2PA 資料無法解析，但其中含有 AI 來源標記：{0}',
    'C2PA データを解析できませんでしたが、AI による生成を示す記録があります：{0}',
    'C2PA 데이터를 해석할 수 없지만 AI 출처 표시가 들어 있습니다: {0}',
    'Die C2PA-Daten ließen sich nicht auswerten, enthalten aber eine KI-Quellenangabe: {0}',
    'Les données C2PA sont illisibles, mais elles contiennent un marqueur de source IA : {0}',
    'No se pudieron interpretar los datos C2PA, pero contienen un marcador de origen de IA: {0}',
    'Não foi possível interpretar os dados C2PA, mas eles contêm um marcador de origem de IA: {0}',
  ),
  rawMarker: table(
    'The bytes “{0}” appear in the MP4 media data, but outside the SEI, so the origin cannot be confirmed.',
    'MP4 媒體資料中出現位元組標記 {0}，但不在 SEI 內，無法確認來源。',
    'MP4 のメディアデータに「{0}」というバイト列がありますが、SEI の外にあるため出所は確認できません。',
    'MP4 미디어 데이터에 “{0}” 바이트가 있지만 SEI 밖에 있어 출처를 확인할 수 없습니다.',
    'In den MP4-Mediendaten kommt die Bytefolge „{0}“ vor, aber außerhalb der SEI. Die Herkunft lässt sich daher nicht bestätigen.',
    'La suite d’octets « {0} » figure dans les données MP4, mais hors du SEI : l’origine ne peut pas être confirmée.',
    'Los bytes «{0}» aparecen en los datos del MP4, pero fuera del SEI, por lo que no se puede confirmar el origen.',
    'Os bytes “{0}” aparecem nos dados do MP4, mas fora do SEI, então não é possível confirmar a origem.',
  ),
  aigc: table(
    'An AIGC label in {0} marks the file as AI-generated.',
    '{0} 中的 AIGC 標籤將檔案標示為 AI 生成。',
    '{0} の AIGC ラベルがAI生成であることを示しています。',
    '{0}의 AIGC 라벨이 AI 생성물임을 표시합니다.',
    'Ein AIGC-Label in {0} kennzeichnet die Datei als KI-generiert.',
    'Un label AIGC dans {0} indique que le fichier est généré par IA.',
    'Una etiqueta AIGC en {0} marca el archivo como generado por IA.',
    'Um rótulo AIGC em {0} marca o arquivo como gerado por IA.',
  ),
  aigcId: table(
    'An AIGC label in {0} marks the file as AI-generated. ProduceID: {1}',
    '{0} 中的 AIGC 標籤將檔案標示為 AI 生成，ProduceID：{1}',
    '{0} の AIGC ラベルがAI生成であることを示しています。ProduceID：{1}',
    '{0}의 AIGC 라벨이 AI 생성물임을 표시합니다. ProduceID: {1}',
    'Ein AIGC-Label in {0} kennzeichnet die Datei als KI-generiert. ProduceID: {1}',
    'Un label AIGC dans {0} indique que le fichier est généré par IA. ProduceID : {1}',
    'Una etiqueta AIGC en {0} marca el archivo como generado por IA. ProduceID: {1}',
    'Um rótulo AIGC em {0} marca o arquivo como gerado por IA. ProduceID: {1}',
  ),
  invisibleFrame: table(
    'Invisible watermark signal in the video frame at {0}s.',
    '影片 {0} 秒處的影格命中隱形浮水印訊號。',
    '動画の {0} 秒のフレームで不可視透かしのシグナルを検出しました。',
    '영상 {0}초 프레임에서 비가시 워터마크 신호를 찾았습니다.',
    'Signal eines unsichtbaren Wasserzeichens im Frame bei {0} s.',
    'Signal de filigrane invisible dans l’image à {0} s.',
    'Señal de marca de agua invisible en el fotograma del segundo {0}.',
    'Sinal de marca d’água invisível no quadro aos {0} s.',
  ),
  invisible: table(
    'Possible invisible watermark signal.',
    '發現疑似隱形浮水印訊號。',
    '不可視透かしと思われるシグナルがあります。',
    '비가시 워터마크로 보이는 신호가 있습니다.',
    'Mögliches Signal eines unsichtbaren Wasserzeichens.',
    'Signal possible de filigrane invisible.',
    'Posible señal de marca de agua invisible.',
    'Possível sinal de marca d’água invisível.',
  ),
  visible: table(
    'Possible visible AI watermark in a video frame corner ({0}).',
    '影片影格角落發現疑似可見的 AI 浮水印（{0}）。',
    '動画フレームの隅に、AIの可視透かしと思われる表示があります（{0}）。',
    '영상 프레임 모서리에 AI 표시로 보이는 워터마크가 있습니다({0}).',
    'Mögliches sichtbares KI-Wasserzeichen in einer Frame-Ecke ({0}).',
    'Filigrane IA visible possible dans un coin de l’image ({0}).',
    'Posible marca de agua visible de IA en una esquina del fotograma ({0}).',
    'Possível marca d’água visível de IA em um canto do quadro ({0}).',
  ),
  system: table(
    'XMP AISystemUsed records the generating system: {0}',
    'XMP AISystemUsed 記錄了生成系統：{0}',
    'XMP AISystemUsed に生成システムの記録があります：{0}',
    'XMP AISystemUsed에 생성 시스템이 기록되어 있습니다: {0}',
    'XMP AISystemUsed nennt das erzeugende System: {0}',
    'XMP AISystemUsed indique le système de génération : {0}',
    'XMP AISystemUsed registra el sistema generador: {0}',
    'XMP AISystemUsed registra o sistema gerador: {0}',
  ),
  prompt: table(
    'XMP contains AIPromptInformation.',
    'XMP 中含有 AIPromptInformation。',
    'XMP に AIPromptInformation があります。',
    'XMP에 AIPromptInformation이 있습니다.',
    'XMP enthält AIPromptInformation.',
    'XMP contient AIPromptInformation.',
    'XMP contiene AIPromptInformation.',
    'XMP contém AIPromptInformation.',
  ),
  artistHash: table(
    'The EXIF Artist field looks like a hash left by a generation pipeline.',
    'EXIF Artist 欄位看起來像生成流程留下的雜湊值。',
    'EXIF Artist が生成処理で残されたハッシュ値のように見えます。',
    'EXIF Artist 필드가 생성 과정에서 남은 해시값처럼 보입니다.',
    'Das EXIF-Feld Artist sieht wie ein Hash aus einer Generierungs-Pipeline aus.',
    'Le champ EXIF Artist ressemble à un hash laissé par une chaîne de génération.',
    'El campo EXIF Artist parece un hash dejado por un proceso de generación.',
    'O campo EXIF Artist parece um hash deixado por um processo de geração.',
  ),
  noCamera: table(
    'Typical camera fields are missing from EXIF, which is more common in AI output.',
    'EXIF 缺少常見的相機欄位，較接近 AI 輸出的情況。',
    'EXIF に一般的なカメラ情報がなく、AIの出力に多い状態です。',
    'EXIF에 일반적인 카메라 필드가 없어 AI 출력물에 더 가까운 상태입니다.',
    'In den EXIF-Daten fehlen typische Kamerafelder, was bei KI-Ausgaben häufiger vorkommt.',
    'Les champs habituels d’un appareil photo manquent dans l’EXIF, ce qui est plus fréquent avec l’IA.',
    'Faltan en EXIF los campos habituales de cámara, algo más común en imágenes de IA.',
    'Faltam no EXIF os campos comuns de câmera, o que é mais frequente em saídas de IA.',
  ),
  id3Comment: table(
    'ID3 comment (COMM) matches a known AI tool: {0}',
    'ID3 COMM 註解命中已知 AI 工具：{0}',
    'ID3 コメント（COMM）が既知のAIツールと一致しました：{0}',
    'ID3 주석(COMM)이 알려진 AI 도구와 일치합니다: {0}',
    'ID3-Kommentar (COMM) passt zu einem bekannten KI-Tool: {0}',
    'Le commentaire ID3 (COMM) correspond à un outil IA connu : {0}',
    'El comentario ID3 (COMM) coincide con una herramienta de IA conocida: {0}',
    'O comentário ID3 (COMM) corresponde a uma ferramenta de IA conhecida: {0}',
  ),
  wavTts: table(
    'Mono {0}Hz / {1}-bit WAV parameters match typical AI text-to-speech output.',
    'WAV 單聲道 {0}Hz / {1}-bit 取樣參數與常見 AI 語音合成輸出一致。',
    'モノラル {0}Hz / {1}-bit の WAV パラメータは一般的なAI音声合成の出力と一致します。',
    '모노 {0}Hz / {1}-bit WAV 파라미터가 일반적인 AI 음성 합성 출력과 일치합니다.',
    'Mono-WAV-Parameter ({0} Hz / {1} Bit) entsprechen typischer KI-Sprachsynthese.',
    'Les paramètres WAV mono {0} Hz / {1} bits correspondent à une synthèse vocale IA typique.',
    'Los parámetros WAV mono de {0} Hz / {1} bits coinciden con la salida típica de síntesis de voz IA.',
    'Os parâmetros WAV mono de {0} Hz / {1} bits correspondem à saída típica de síntese de voz por IA.',
  ),
  audioCutoff: table(
    'Audio spectrum shows a sharp bandwidth cutoff at {0}Hz ({2}% of {1}Hz Nyquist).',
    '音訊頻譜在 {0}Hz 處存在陡峭頻寬截斷（佔奈奎斯特頻率 {1}Hz 的 {2}%）。',
    '音声スペクトルに {0}Hz での急峻な帯域カットオフがあります（ナイキスト周波数 {1}Hz の {2}%）。',
    '오디오 스펙트럼의 {0}Hz 부근에서 급격한 대역폭 차단이 감지되었습니다(나이퀴스트 주파수 {1}Hz의 {2}%).',
    'Das Audiospektrum zeigt einen abrupten Bandbreitenabfall bei {0} Hz ({2} % der Nyquist-Frequenz {1} Hz).',
    'Le spectre audio présente une coupure nette de bande passante à {0} Hz ({2} % de la fréquence de Nyquist {1} Hz).',
    'El espectro de audio muestra un corte abrupto de ancho de banda en {0} Hz ({2} % de la frecuencia de Nyquist de {1} Hz).',
    'O espectro de áudio mostra um corte acentuado de largura de banda em {0} Hz ({2}% da frequência de Nyquist de {1} Hz).',
  ),
  audioFlatness: table(
    'Low spectral flatness ({0}) in low-sample-rate mono audio, consistent with some AI voice synthesis.',
    '低取樣率單聲道音訊頻譜平坦度偏低（{0}），與部分 AI 語音合成特徵一致。',
    '低サンプルレートのモノラル音声でスペクトル平坦度が低く（{0}）、一部のAI音声合成の特徴と一致します。',
    '저샘플레이트 모노 오디오의 스펙트럼 평탄도가 낮아({0}) 일부 AI 음성 합성 특성과 일치합니다.',
    'Niedrige spektrale Flachheit ({0}) bei Mono-Audio mit niedriger Abtastrate, typisch für manche KI-Sprachsynthese.',
    'Faible planéité spectrale ({0}) dans un audio mono à faible fréquence d’échantillonnage, cohérente avec certaines voix de synthèse IA.',
    'Baja planitud espectral ({0}) en audio mono de baja frecuencia de muestreo, coherente con cierta síntesis de voz IA.',
    'Baixa planicidade espectral ({0}) em áudio mono de baixa taxa de amostragem, consistente com parte da síntese de voz por IA.',
  ),
};

const SIGNAL_RULES = [
  [/^(C2PA digitalSourceType|XMP DigitalSourceType) 指向 AI 来源：(.+)$/s, 'source'],
  [/^文件名命中已知 AI 工具模式：(.+)$/s, 'fileName'],
  [/^C2PA manifest 声明的模型或版本：(.+)$/s, 'c2paModel'],
  [/^C2PA manifest 声明的生成服务：(.+)$/s, 'c2paService'],
  [/^C2PA 数据无法解析，但其中含有 AI 来源标记：(.+)$/s, 'c2paUnparsed'],
  [/^MP4 媒体数据中出现字节标记 (.+)，但不在 SEI 内，无法确认来源。$/s, 'rawMarker'],
  // Sent by engine builds from before 2026-12, which browsers may keep cached for days.
  [/^(C2PA manifest) 引用了 (Google) 内容凭证生成链路。$/, 'tool'],
  [/^(MP4|XMP)(?: TC260)? AIGC 标签标记为 AI 生成，ProduceID：(.+)$/s, 'aigcId'],
  [/^(MP4|XMP)(?: TC260)? AIGC 标签标记为 AI 生成。$/, 'aigc'],
  [/^(EXIF \S+) 中发现 AIGC 标签。$/, 'aigc'],
  [/^视频帧 ([\d.]+)s 命中隐形水印信号。$/, 'invisibleFrame'],
  [/^发现疑似隐形水印信号。$/, 'invisible'],
  [/^视频帧角落发现疑似可见 AI 水印：(.+)。$/, 'visible'],
  [/^XMP AISystemUsed 记录了生成系统：(.+)$/s, 'system'],
  [/^XMP 中发现 AIPromptInformation。$/, 'prompt'],
  [/^EXIF Artist 字段看起来像生成链路留下的哈希值。$/, 'artistHash'],
  [/^EXIF 中缺少典型相机字段，和 AI 输出更一致。$/, 'noCamera'],
  [/^ID3 COMM 注释命中已知 AI 工具：(.+)$/s, 'id3Comment'],
  [/^WAV 单声道 ([\d.]+)Hz \/ ([\d.]+)-bit 采样参数与常见 AI 语音合成输出一致。$/, 'wavTts'],
  [
    /^音频频谱在 ([\d.]+)Hz 处存在陡峭带宽截断（占奈奎斯特频率 ([\d.]+)Hz 的 ([\d.]+)%）。$/,
    'audioCutoff',
  ],
  [/^低采样率单声道音频频谱平坦度偏低（([\d.]+)），与部分 AI 语音合成特征一致。$/, 'audioFlatness'],
  [/^(.+?) (?:字段)?命中(?:已知)? ?AI ?(?:视频)?(?:工具|平台)：(.+)$/s, 'tool'],
  [/^(EXIF .+?) 字段引用了 AI 工具。$/, 'toolField'],
];
const PNG_CHUNK_RULE = /^PNG 文本块 (.+) 命中 AI 工具。$/s;

const limitationMap = new Map(LIMITATIONS);
// Earlier wording of the C2PA note, sent by the same cached builds.
limitationMap.set(
  '浏览器版会读取 C2PA Content Credentials / JUMBF 中的来源文本，但不做完整签名和证书链验证。',
  limitationMap.get(
    '浏览器版会校验 C2PA 签名，但没有内置信任列表，无法确认签发者身份；声明内容由签发者自己填写。',
  ),
);

export function translateLimitation(message, lang) {
  return limitationMap.get(message)?.[lang] ?? message;
}

export function translateSignal(message, lang) {
  if (!LOCALES.includes(lang) || typeof message !== 'string') return message;
  const chunk = message.match(PNG_CHUNK_RULE);
  if (chunk) return SIGNAL_TEMPLATES.toolField[lang].replace('{0}', () => `PNG ${chunk[1]}`);
  for (const [pattern, key] of SIGNAL_RULES) {
    const match = message.match(pattern);
    if (match)
      return SIGNAL_TEMPLATES[key][lang].replace(
        /\{(\d)\}/g,
        (_, index) => match[Number(index) + 1],
      );
  }
  return message;
}

export function localizeReport(report, lang) {
  if (!report || !LOCALES.includes(lang)) return report;
  return {
    ...report,
    signals: (report.signals || []).map((signal) => ({
      ...signal,
      description: translateSignal(signal.description, lang),
    })),
    limitations: (report.limitations || []).map((item) => translateLimitation(item, lang)),
  };
}

// ─── Raw metadata inspectors (/tools/) ───────────────────────────────
// Field labels and parser notes, in English for every non-Chinese locale.
const INSPECTOR_TEXT = {
  基础: 'Basics',
  'AI / 生成工具': 'AI / generation tool',
  位置: 'Location',
  软件: 'Software',
  时间: 'Time',
  '版权 / 作者': 'Copyright / author',
  相机: 'Camera',
  'ComfyUI 工作流': 'ComfyUI workflow',
  'A1111 / Stable Diffusion 参数': 'A1111 / Stable Diffusion parameters',
  'NovelAI 元数据': 'NovelAI metadata',
  'PNG 文本块': 'PNG text chunk',
  'EXIF/XMP 阅读器当前仅支持 JPEG / PNG / WebP / GIF / BMP / TIFF 图片。':
    'The EXIF/XMP reader supports JPEG, PNG, WebP, GIF, BMP and TIFF images.',
  '当前浏览器版仅支持常见图片和 MP4 / MOV / M4V / WebM / AVI 视频文件。':
    'The browser version supports common images and MP4, MOV, M4V, WebM and AVI video files.',
  '当前浏览器版仅支持常见图片、MP4 / MOV / M4V / WebM / AVI 视频和 MP3 / WAV / M4A 音频文件。':
    'The browser version supports common images, MP4 / MOV / M4V / WebM / AVI videos, and MP3 / WAV / M4A audio files.',
  '当前浏览器版仅支持 JPEG / PNG / WebP / GIF / BMP / TIFF 图片。':
    'The browser version supports JPEG, PNG, WebP, GIF, BMP and TIFF images.',
  '元数据字段可以被编辑或删除，不能单独作为法律级证明。':
    'Metadata fields can be edited or removed, so they are not legal proof on their own.',
  '复制安全摘要会跳过 GPS、序列号、作者联系方式、提示词和嵌入缩略图等敏感字段。':
    'The safe summary skips sensitive fields such as GPS, serial numbers, author contacts, prompts and embedded thumbnails.',
  '未读取到 EXIF 字段。': 'No EXIF fields were read.',
  '未读取到 EXIF 字段；该格式可能不含 EXIF，或元数据已被移除。':
    'No EXIF fields were read. The format may not carry EXIF, or the metadata was removed.',
  '发现 XMP 包，但未提取到简单字段；可查看原始 XMP XML。':
    'An XMP packet was found but no simple fields could be extracted. See the raw XMP XML.',
  '未发现可读 XMP packet。': 'No readable XMP packet was found.',
  'PNG 参数提取器只支持 PNG 文件。请上传包含 tEXt / iTXt / zTXt 文本块的原始 PNG。':
    'The PNG parameter extractor only supports PNG files. Use an original PNG that contains tEXt, iTXt or zTXt chunks.',
  '未发现 PNG tEXt / iTXt / zTXt 文本工作流；这不代表图片不是 AI 生成，只代表该文件没有保留可读文本参数。':
    'No PNG tEXt, iTXt or zTXt workflow was found. This only means the file kept no readable text parameters; the image may still be AI-generated.',
  '发现 ComfyUI prompt/workflow 结构。': 'ComfyUI prompt/workflow structure found.',
  '未发现 ComfyUI prompt/workflow 结构。': 'No ComfyUI prompt/workflow structure found.',
  '发现 AUTOMATIC1111 / Stable Diffusion parameters。':
    'AUTOMATIC1111 / Stable Diffusion parameters found.',
  '未发现 A1111 parameters 文本块。': 'No A1111 parameters chunk found.',
  '发现 NovelAI 相关元数据。': 'NovelAI metadata found.',
  '未发现 NovelAI 相关元数据。': 'No NovelAI metadata found.',
  '未识别为 MP4/MOV/M4V 容器。': 'Not recognized as an MP4/MOV/M4V container.',
  '当前专用检查器优先覆盖 MP4 / MOV / M4V 容器；WebM/AVI 可使用首页通用检测器做基础检查。':
    'This inspector covers MP4, MOV and M4V containers. For WebM or AVI, use the general detector on the homepage.',
  '没有容器信号不代表视频不是 AI 生成。':
    'Missing container signals do not mean the video is not AI-generated.',
  '容器检查不会一开始加载 ffmpeg.wasm；抽样帧水印仍由首页通用检测器按需执行。':
    'The container check does not load ffmpeg.wasm. Frame watermark sampling runs on demand in the general detector.',
  '未发现平台字段不代表视频不是 AI 生成，转码和剪辑导出常会移除来源字段。':
    'Missing platform fields do not mean the video is not AI-generated. Transcoding and editor exports often remove origin fields.',
  'box 树输出已截断到前 240 个节点，避免大文件阻塞页面。':
    'The box tree is cut to the first 240 nodes to keep the page responsive.',
};
const INSPECTOR_COUNTS = [
  [
    /^PNG 压缩文本累计解压大小已达到上限，已跳过后续压缩文本块。$/,
    'The total size limit for decompressed PNG text was reached. Later compressed chunks were skipped.',
  ],
  [
    /^(\S+) (.*) 解压失败：解压后大小超过限制（最多 (.+) 字节）。$/,
    '$1 $2 could not be decompressed: the result exceeds the $3 byte limit.',
  ],
  [
    /^(\S+) (.*) 解压失败：解压后的文本不是有效的 UTF-8。$/,
    '$1 $2 could not be decompressed: the text is not valid UTF-8.',
  ],
  [/^(\S+) (.*) 解压失败：(.*)$/, '$1 $2 could not be decompressed: $3'],
  [
    /^PNG chunk length 超出文件边界，后续文本块可能被截断。$/,
    'A PNG chunk length runs past the end of the file. Later text chunks may be cut off.',
  ],
  [/^(\S+) 文本块缺少 keyword 分隔符。$/, '$1 chunk has no keyword separator.'],
  [/^(.+) 缺少压缩方法字段。$/, '$1 has no compression method field.'],
  [/^(.+) 使用未知压缩方法 (.+)。$/, '$1 uses unknown compression method $2.'],
  [/^(.+) 缺少压缩标记。$/, '$1 has no compression flag.'],
  [/^(.+) 缺少 (language tag|translated keyword)。$/, '$1 has no $2.'],
  [/^(.+) 文本不是 UTF-8。$/, '$1 text is not UTF-8.'],
  [/^(.+) 不是 UTF-8。$/, '$1 is not UTF-8.'],
  [/^读取到 (\d+) 个 EXIF\/XMP\/基础字段。$/, '$1 EXIF/XMP/basic fields read.'],
  [
    /^(\d+) 个字段被标记为 AI\/生成工具相关。$/,
    '$1 fields marked as AI or generation-tool related.',
  ],
  [
    /^(\d+) 个字段被标记为敏感，复制摘要默认跳过。$/,
    '$1 fields marked as sensitive and skipped in the copied summary.',
  ],
  [/^发现 (\d+) 个 PNG 文本块。$/, '$1 PNG text chunks found.'],
  [/^识别到 (\d+) 个 MP4\/MOV box 节点。$/, '$1 MP4/MOV box nodes recognized.'],
  [/^读取到 (\d+) 个 ilst 元数据字段。$/, '$1 ilst metadata fields read.'],
  [/^发现 (\d+) 条 AI 视频相关容器信号。$/, '$1 AI video container signals found.'],
];

export function translateInspectorText(message, lang) {
  if (typeof message !== 'string' || lang.startsWith('zh')) return message;
  if (INSPECTOR_TEXT[message]) return INSPECTOR_TEXT[message];
  const count = INSPECTOR_COUNTS.find(([pattern]) => pattern.test(message));
  return count ? message.replace(...count) : message;
}

export function localizeInspectorReport(report, lang) {
  if (!report || lang.startsWith('zh-CN')) return report;
  const text = (value) => translateInspectorText(value, lang);
  const localized = { ...report };
  for (const key of ['summary', 'warnings']) {
    if (Array.isArray(report[key])) localized[key] = report[key].map(text);
  }
  if (Array.isArray(report.fields))
    localized.fields = report.fields.map((field) => ({ ...field, group: text(field.group) }));
  if (Array.isArray(report.blobs))
    localized.blobs = report.blobs.map((blob) => ({
      ...blob,
      title: text(blob.title),
      kind: text(blob.kind),
    }));
  if (Array.isArray(report.signals)) {
    localized.signals = report.signals.map((signal) => ({
      ...signal,
      description: translateSignal(signal.description, lang),
    }));
  }
  return localized;
}
