import zhCN from './localized-tools/zh-CN.json';
import zhTW from './localized-tools/zh-TW.json';
import en from './localized-tools/en.json';
import ja from './localized-tools/ja.json';
import ko from './localized-tools/ko.json';
import de from './localized-tools/de.json';

export const TOOL_LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de'];
export const TOOL_SLUGS = [
  'c2pa-validator',
  'c2pa-viewer',
  'exif-xmp-reader',
  'png-parameter-extractor',
  'mp4-metadata-inspector',
];

const MEDIA_ACCEPT =
  'image/jpeg,image/png,image/webp,image/avif,image/heif,image/heic,image/gif,image/bmp,image/tiff,application/pdf,video/mp4,video/quicktime,video/webm,video/x-m4v,.jpg,.jpeg,.png,.webp,.avif,.heif,.heic,.gif,.bmp,.tif,.tiff,.pdf,.mp4,.mov,.m4v,.webm';

export const TOOL_TECH = {
  'c2pa-validator': {
    accept: MEDIA_ACCEPT,
    samples: [
      {
        key: 'fireflyC2pa',
        url: '/samples/verified-ai-credentials.jpg',
        name: 'verified-ai-credentials.jpg',
      },
      {
        key: 'tamperedC2pa',
        url: '/samples/tampered-signature.jpg',
        name: 'tampered-signature.jpg',
      },
    ],
  },
  'c2pa-viewer': {
    accept: MEDIA_ACCEPT,
    samples: [
      {
        key: 'fireflyC2pa',
        url: '/samples/verified-ai-credentials.jpg',
        name: 'verified-ai-credentials.jpg',
      },
      {
        key: 'tamperedC2pa',
        url: '/samples/tampered-signature.jpg',
        name: 'tampered-signature.jpg',
      },
    ],
  },
  'exif-xmp-reader': {
    accept:
      'image/jpeg,image/png,image/webp,image/avif,image/heif,image/heic,image/gif,image/bmp,image/tiff,.jpg,.jpeg,.png,.webp,.avif,.heif,.heic,.gif,.bmp,.tif,.tiff',
    samples: [
      {
        key: 'exifJpeg',
        url: '/samples/verified-ai-credentials.jpg',
        name: 'verified-ai-credentials.jpg',
      },
    ],
  },
  'png-parameter-extractor': {
    accept: 'image/png,.png',
    samples: [
      {
        key: 'comfyuiPng',
        url: '/samples/generation-parameters.png',
        name: 'generation-parameters.png',
      },
    ],
  },
  'mp4-metadata-inspector': {
    accept: 'video/mp4,video/quicktime,video/x-m4v,.mp4,.mov,.m4v',
    samples: [{ key: 'veoMp4', url: '/samples/unboxing-video.mp4', name: 'unboxing-video.mp4' }],
  },
};

export const TOOL_LOCALES = { 'zh-CN': zhCN, 'zh-TW': zhTW, en, ja, ko, de };
