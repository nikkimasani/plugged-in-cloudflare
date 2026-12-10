import { fetchWithTimeout, stripHtml } from './util.js';
import { supportsExcerpt } from './source-review.js';

const SOURCES = {
  'www.gutenberg.org': 'Project Gutenberg',
  'en.wikisource.org': 'Wikisource',
  'www.loc.gov': 'Library of Congress',
  'www.archives.gov': 'National Archives',
  'founders.archives.gov': 'Founders Online',
  'science.nasa.gov': 'NASA',
  'www.nasa.gov': 'NASA',
  'www.noaa.gov': 'NOAA',
  'oceanservice.noaa.gov': 'NOAA Ocean Service',
  'naturalhistory.si.edu': 'Smithsonian National Museum of Natural History',
  'www.si.edu': 'Smithsonian',
  'www.usgs.gov': 'USGS',
  'www.britannica.com': 'Britannica',
  'www.metmuseum.org': 'The Metropolitan Museum of Art',
};

export const SPARK_SOURCE_HOSTS = Object.keys(SOURCES).join(', ');

export async function sparkSource(link, excerpt, min) {
  let url;
  try { url = new URL(link); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !Object.hasOwn(SOURCES, url.hostname)) return null;
  try {
    const response = await fetchWithTimeout(url.href, { redirect: 'error', headers: { accept: 'text/html' } }, 5000);
    if (!response.ok) return null;
    const body = stripHtml((await response.text()).slice(0, 1500000));
    return supportsExcerpt(excerpt, body, min) ? { url: url.href, label: SOURCES[url.hostname] } : null;
  } catch {
    return null;
  }
}
