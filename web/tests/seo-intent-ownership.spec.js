import { test, expect } from '@playwright/test';

const guideCases = [
  {
    path: '/en/platforms/comfyui/',
    intent: 'informational-guide',
    title: 'ComfyUI Workflow from Image',
    h1: 'ComfyUI EXIF Explained',
    marker: 'ComfyUI / Stable Diffusion XL PNG',
    toolHref: '/en/tools/png-parameter-extractor/',
  },
  {
    path: '/en/platforms/stable-diffusion/',
    intent: 'informational-guide',
    title: 'Stable Diffusion PNG Info',
    h1: 'Stable Diffusion PNG Info Explained',
    marker: 'AUTOMATIC1111 convention',
    toolHref: '/en/tools/png-parameter-extractor/',
  },
  {
    path: '/en/platforms/firefly/',
    intent: 'verification-guide',
    title: 'Adobe Firefly Content Credentials',
    h1: 'Adobe Firefly C2PA Checker',
    marker: 'Adobe Firefly JPEG',
    toolHref: '/en/tools/c2pa-validator/',
  },
];

test('English opportunity pages are static guides with a single explicit tool owner', async ({
  page,
}) => {
  for (const item of guideCases) {
    await page.goto(item.path);

    await expect(page).toHaveTitle(new RegExp(item.title));
    await expect(page.locator('.priority-seo-page')).toHaveAttribute(
      'data-seo-intent',
      item.intent,
    );
    await expect(page.locator('h1')).toContainText(item.h1);
    await expect(page.getByText(item.marker, { exact: false }).first()).toBeVisible();
    await expect(page.locator(`a[href="${item.toolHref}"]`).first()).toBeVisible();
    await expect(page.locator('#tool-file-input')).toHaveCount(0);
    await expect(page.locator('h1')).toHaveCount(1);
  }
});

test('ComfyUI guide answers the storage question instead of acting like the upload tool', async ({
  page,
}) => {
  await page.goto('/en/platforms/comfyui/');

  await expect(page.locator('.lead-text')).toContainText('not camera EXIF');
  await expect(page.getByRole('heading', { name: 'Guide page or extraction tool?' })).toBeVisible();
  await expect(page.getByText('prompt and workflow PNG chunks', { exact: false })).toBeVisible();
  await expect(page.locator('a[href="/en/tools/png-parameter-extractor/"]').first()).toContainText(
    'Extract',
  );
});

test('Stable Diffusion guide separates A1111 parameters from ComfyUI workflow JSON', async ({
  page,
}) => {
  await page.goto('/en/platforms/stable-diffusion/');

  await expect(page.getByText('parameters key', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('prompt and workflow keys', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('NovelAI', { exact: false }).first()).toBeVisible();
});

test('Firefly page exposes the verification promise and real-sample status above the fold', async ({
  page,
}) => {
  await page.goto('/en/platforms/firefly/');

  await expect(page.locator('.article-meta')).toContainText(
    'Free · No sign-up · Local browser verification',
  );
  await expect(page.getByText('valid rather than trusted', { exact: false }).first()).toBeVisible();
  await expect(page.locator('a[href="/en/tools/c2pa-validator/"]').first()).toContainText('Check');
});

test('PNG Parameter Extractor owns the transactional upload intent', async ({ page }) => {
  await page.goto('/en/tools/png-parameter-extractor/');

  await expect(page).toHaveTitle(
    'PNG Info Online: Parameter Extractor for ComfyUI & A1111 | AICheck365',
  );
  await expect(page.locator('.priority-seo-page')).toHaveAttribute(
    'data-seo-intent',
    'transactional-tool',
  );
  await expect(page.locator('.priority-seo-page')).toHaveAttribute(
    'data-tool-owner',
    'png-parameter-extractor',
  );
  await expect(page.locator('h1')).toHaveText(
    'PNG Parameter Extractor for ComfyUI, A1111 and NovelAI',
  );
  await expect(page.locator('#tool-file-input')).toHaveAttribute('accept', /png/);
  await expect(page.locator('#tool-filter')).toBeVisible();
  await expect(page.locator('#tool-copy')).toBeVisible();
  await expect(page.locator('#tool-export')).toBeVisible();
  await expect(page.locator('a[href="/en/platforms/comfyui/"]').first()).toBeVisible();
  await expect(page.locator('a[href="/en/platforms/stable-diffusion/"]').first()).toBeVisible();
});

test('intent pages are present in the initial server-rendered HTML', async ({ request }) => {
  const expected = [
    ['/en/platforms/comfyui/', 'data-seo-intent="informational-guide"', 'ComfyUI EXIF Explained'],
    [
      '/en/platforms/stable-diffusion/',
      'data-seo-intent="informational-guide"',
      'Stable Diffusion PNG Info Explained',
    ],
    [
      '/en/platforms/firefly/',
      'data-seo-intent="verification-guide"',
      'Adobe Firefly C2PA Checker',
    ],
    [
      '/en/tools/png-parameter-extractor/',
      'data-seo-intent="transactional-tool"',
      'PNG Parameter Extractor for ComfyUI',
    ],
  ];

  for (const [pathname, intentMarkup, h1] of expected) {
    const response = await request.get(pathname);
    expect(response.ok(), pathname).toBeTruthy();
    const html = await response.text();
    expect(html, pathname).toContain(intentMarkup);
    expect(html, pathname).toContain(h1);
  }
});

test('English AI video detector owns the transactional video intent with the real detector', async ({
  page,
  request,
}) => {
  await page.goto('/en/ai-video-detector/');

  await expect(page).toHaveTitle(
    'Free AI Video Detector: Check MP4 & MOV Files Online | AICheck365',
  );
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toContainText('Free AI Video Detector');
  await expect(page.locator('.priority-seo-page')).toHaveAttribute(
    'data-tool-owner',
    'ai-video-detector',
  );
  await expect(page.locator('#file-input')).toHaveAttribute('accept', /video\/mp4/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://www.aicheck365.com/en/ai-video-detector/',
  );

  for (const pathname of ['/en/', '/en/blog/how-to-detect-ai-videos/']) {
    const html = await (await request.get(pathname)).text();
    expect(html, pathname).toContain('href="/en/ai-video-detector/"');
  }
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('https://www.aicheck365.com/en/ai-video-detector/');
});

test('Japanese AI illustration checker embeds the detector and stays single-language', async ({
  page,
  request,
}) => {
  await page.goto('/ja/ai-illust-checker/');

  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toContainText('AIイラスト判定ツール');
  await expect(page.locator('.priority-seo-page')).toHaveAttribute(
    'data-tool-owner',
    'ai-illust-checker',
  );
  await expect(page.locator('#file-input')).toHaveAttribute('accept', /image\/png/);
  await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);

  const home = await (await request.get('/ja/')).text();
  expect(home).toContain('href="/ja/ai-illust-checker/"');
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('https://www.aicheck365.com/ja/ai-illust-checker/');
});

test('Korean and Traditional Chinese AI image checkers embed the detector and stay single-language', async ({
  page,
  request,
}) => {
  const cases = [
    ['ko', 'AI 사진·그림 판독기'],
    ['zh-TW', 'AI 圖片辨識網站'],
  ];
  const sitemap = await (await request.get('/sitemap-0.xml')).text();

  for (const [lang, h1] of cases) {
    const pathname = `/${lang}/ai-image-checker/`;
    await page.goto(pathname);

    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toContainText(h1);
    await expect(page.locator('.priority-seo-page')).toHaveAttribute(
      'data-tool-owner',
      'ai-image-checker',
    );
    await expect(page.locator('#file-input')).toHaveAttribute('accept', /image\/png/);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);

    for (const linkingPage of [`/${lang}/`, `/${lang}/blog/how-to-detect-ai-images/`]) {
      expect(await (await request.get(linkingPage)).text(), linkingPage).toContain(
        `href="${pathname}"`,
      );
    }
    expect(sitemap).toContain(`https://www.aicheck365.com${pathname}`);
  }
});

test('Spanish AI video detector embeds the detector, pairs with English and is linked from Spanish video pages', async ({
  page,
  request,
}) => {
  const pathname = '/es/detector-de-videos-ia/';
  await page.goto(pathname);

  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toContainText('Detector de videos IA gratis');
  await expect(page.locator('.priority-seo-page')).toHaveAttribute(
    'data-tool-owner',
    'detector-de-videos-ia',
  );
  await expect(page.locator('#file-input')).toHaveAttribute('accept', /video\/mp4/);

  for (const linkingPage of ['/es/', '/es/blog/how-to-detect-ai-videos/', '/es/platforms/sora/']) {
    expect(await (await request.get(linkingPage)).text(), linkingPage).toContain(
      `href="${pathname}"`,
    );
  }
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain(`https://www.aicheck365.com${pathname}`);
});

test('English and Spanish video detectors declare each other as hreflang alternates', async ({
  page,
}) => {
  for (const pathname of ['/en/ai-video-detector/', '/es/detector-de-videos-ia/']) {
    await page.goto(pathname);
    const alternates = await page
      .locator('link[rel="alternate"][hreflang]')
      .evaluateAll((links) =>
        Object.fromEntries(
          links.map((link) => [link.getAttribute('hreflang'), new URL(link.href).pathname]),
        ),
      );
    expect(alternates, pathname).toEqual({
      'x-default': '/en/ai-video-detector/',
      en: '/en/ai-video-detector/',
      es: '/es/detector-de-videos-ia/',
    });
  }
});

test('Spanish AI image detector owns the image tool intent', async ({ page, request }) => {
  const pathname = '/es/detector-de-imagenes-ia/';
  await page.goto(pathname);
  await expect(page.locator('h1')).toContainText('Detector de imágenes IA');
  await expect(page.locator('#file-input')).toHaveAttribute('accept', /image\/png/);
  await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
  for (const linkingPage of [
    '/es/',
    '/es/blog/how-to-detect-ai-images/',
    '/es/detector-de-videos-ia/',
  ]) {
    expect(await (await request.get(linkingPage)).text(), linkingPage).toContain(
      `href="${pathname}"`,
    );
  }
});

test('the Veo sample button reports only signals stored in the file, in the page language', async ({
  page,
}) => {
  await page.goto('/en/ai-video-detector/');
  await page.locator('button[data-file-ref]').click();
  const report = page.locator('#report');
  await expect(report).toBeVisible({ timeout: 60000 });
  await expect(report).toContainText('trainedAlgorithmicMedia');
  await expect(report).not.toContainText('The file name matches');
  expect(await report.innerText()).not.toMatch(/[\u4e00-\u9fff]/);
});
