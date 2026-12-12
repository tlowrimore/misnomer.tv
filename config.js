// Where large media is served from. Update PROD_MEDIA_BASE when the bucket's
// custom domain moves (planned: https://media.misnomer.tv/).
const PROD_MEDIA_BASE = 'https://misnomer-media.coroutine.ai/';
const DEV_MEDIA_BASE = '/media/';

const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

export const MEDIA_BASE = isLocal ? DEV_MEDIA_BASE : PROD_MEDIA_BASE;

export const mediaUrl = (path) => MEDIA_BASE + path.replace(/^\/+/, '');
