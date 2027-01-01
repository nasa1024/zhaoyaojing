// Affiliate cards on platform guide pages, keyed by platform slug.
//
// Every entry ships disabled. TODO(owner): to turn one on, first configure the
// partner URL in the Worker (AFFILIATE_LINKS_JSON), because /go/<partnerSlug>
// answers 404 until then, and only then set `enabled: true` here.
// See docs/seo/impact-affiliate-setup.md.
//
// `partnerSlug` must exist in web/affiliate-links.js. A locale without copy
// renders no card.
export const PLATFORM_AFFILIATES = {
  firefly: {
    partnerSlug: 'adobe-firefly',
    enabled: false,
    placement: 'platform-guide',
    copy: {
      en: {
        title: 'Adobe Firefly',
        body: 'Adobe’s own generator for images and video. This is a partner link and has no effect on how AICheck365 reads your files.',
        cta: 'Visit Adobe Firefly',
      },
      'zh-TW': {
        title: 'Adobe Firefly',
        body: 'Adobe 官方的圖片與影片生成工具。這是合作夥伴連結，不影響 AICheck365 的檢測方式。',
        cta: '前往 Adobe Firefly',
      },
      ja: {
        title: 'Adobe Firefly',
        body: 'Adobe 公式の画像・動画生成ツールです。これはパートナーリンクで、AICheck365 の判定方法には影響しません。',
        cta: 'Adobe Firefly を見る',
      },
      ko: {
        title: 'Adobe Firefly',
        body: 'Adobe의 공식 이미지·영상 생성 도구입니다. 제휴 링크이며 AICheck365의 검사 방식에는 영향을 주지 않습니다.',
        cta: 'Adobe Firefly 방문',
      },
      de: {
        title: 'Adobe Firefly',
        body: 'Adobes eigener Generator für Bilder und Videos. Dies ist ein Partnerlink und hat keinen Einfluss darauf, wie AICheck365 Ihre Dateien prüft.',
        cta: 'Adobe Firefly besuchen',
      },
    },
  },
  // Template for another partner (add its slug to web/affiliate-links.js first):
  // '<platform slug>': {
  //   partnerSlug: '<go slug>',
  //   enabled: false,
  //   placement: 'platform-guide',
  //   copy: { en: { title: '', body: '', cta: '' } },
  // },
};

/** Returns the card to render for a platform page, or null when it is off. */
export function platformAffiliate(slug, lang, registry = PLATFORM_AFFILIATES) {
  const entry = Object.hasOwn(registry, slug ?? '') ? registry[slug] : undefined;
  if (entry?.enabled !== true) return null;
  const copy = entry.copy?.[lang];
  if (!copy) return null;
  const { partnerSlug, placement } = entry;
  const query = new URLSearchParams({ locale: lang, placement });
  return { ...copy, partnerSlug, placement, href: `/go/${partnerSlug}?${query}` };
}
