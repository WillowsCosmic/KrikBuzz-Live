export default function manifest() {
  return {
    name: 'Krikbuzz Live · AI Match Centre',
    short_name: 'Krikbuzz',
    description: 'Real-time cricket match centre with ball-by-ball replay, predictions & AI commentary.',
    start_url: '/',
    display: 'standalone',
    background_color: '#090D16',
    theme_color: '#0B1F3A',
    icons: [
      {
        src: '/favicon.ico',
        sizes: '64x64 32x32 24x24 16x16',
        type: 'image/x-icon',
      },
    ],
  };
}
