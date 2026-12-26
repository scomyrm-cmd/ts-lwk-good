import type { ContentItem, LocalText } from '../types/cms';

const local = (fr: string, ar: string, en: string): LocalText => ({ fr, ar, en });
const base: ContentItem = {
  id: '', slug: '', kind: 'photo', status: 'published', title: local('', '', ''), summary: local('', '', ''),
  body: local('', '', ''), category: 'school', cover: '', alt: local('', '', ''), media: '', source: '',
  credit: 'Photos fournies avec autorisation', author: '', ownerId: '', clubId: '', albumId: '',
  grade: '', subject: '', location: 'Collège Anwal, Khénifra', startsAt: '', endsAt: '',
  publishedAt: '2026-12-26T00:00:00.000Z', expiresAt: '', featured: false, priority: 'normal',
  consent: true, updatedAt: '2026-12-26T00:00:00.000Z', revision: 1,
  seoTitle: local('', '', ''), seoDescription: local('', '', ''),
};

export const schoolPhotos: ContentItem[] = [
  { ...base, id: 'anwal-school-courtyard', slug: 'cour-du-college-anwal', albumId: 'anwal-school-album', cover: '/images/anwal-courtyard.webp',
    title: local('La cour du collège', 'ساحة المؤسسة', 'The school courtyard'), alt: local('Cour ensoleillée et bâtiments du collège Anwal', 'ساحة ومباني إعدادية أنوال في يوم مشمس', 'Anwal Middle School courtyard and buildings on a sunny day') },
  { ...base, id: 'anwal-school-entrance', slug: 'entree-du-college-anwal', albumId: 'anwal-school-album', cover: '/images/anwal-entrance.webp',
    title: local('L’entrée du collège', 'مدخل المؤسسة', 'The school entrance'), alt: local('Portail et enseigne du collège Anwal', 'بوابة ولافتة إعدادية أنوال', 'Anwal Middle School entrance gate and sign') },
  { ...base, id: 'anwal-school-courtyard-cloudy', slug: 'cour-anwal-nuages', albumId: 'anwal-school-album', cover: '/images/anwal-courtyard-cloudy.webp',
    title: local('Une autre vue de la cour', 'منظر آخر للساحة', 'Another view of the courtyard'), alt: local('Cour et bâtiments sous un ciel nuageux', 'ساحة المؤسسة ومبانيها تحت سماء غائمة', 'School courtyard and buildings beneath a cloudy sky') },
];

export const schoolAlbum: ContentItem = {
  ...base, id: 'anwal-school-album', slug: 'le-college-en-images', kind: 'album', cover: schoolPhotos[0].cover,
  title: local('Notre collège en images', 'مؤسستنا بالصور', 'Our school in pictures'),
  alt: schoolPhotos[0].alt,
};
