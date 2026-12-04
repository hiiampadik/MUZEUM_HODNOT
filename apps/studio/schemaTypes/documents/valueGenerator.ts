import { defineType, defineField, defineArrayMember } from 'sanity';
import { EarthGlobeIcon } from '@sanity/icons';

/** Generátor hodnôt (singleton): cover + page builder + map and list of schools. */
export const valueGenerator = defineType({
  name: 'valueGenerator',
  title: 'Generátor hodnôt',
  type: 'document',
  icon: EarthGlobeIcon,
  fields: [
    defineField({
      name: 'cover',
      title: 'Cover obrázok (náhľad)',
      type: 'coverImage',
      description:
        'Hlavný náhľadový obrázok — používa sa pre OG (zdieľanie) a dlaždicu na domovskej stránke. Bez ditheringu.',
    }),
    defineField({
      name: 'topCover',
      title: 'Cover — horný okraj',
      type: 'coverImage',
      description:
        'Obrázok pri vrchu stránky, roztiahnutý cez celú šírku. Nahráva sa v originálnej veľkosti (bez zmenšovania).',
    }),
    defineField({
      name: 'bottomCover',
      title: 'Cover — spodný okraj',
      type: 'coverImage',
      description:
        'Obrázok pri spodku stránky (nad pätičkou), roztiahnutý cez celú šírku. Originálna veľkosť.',
    }),
    defineField({
      name: 'content',
      title: 'Obsah',
      type: 'pageBuilder',
    }),
    defineField({
      name: 'showMap',
      title: 'Zobraziť mapu',
      type: 'boolean',
      initialValue: true,
      description:
        'Keď je vypnuté, mapa sa na stránke nezobrazí. Nevyplnená hodnota znamená zobraziť.',
    }),
    defineField({
      name: 'showList',
      title: 'Zobraziť zoznam',
      type: 'boolean',
      initialValue: true,
      description:
        'Keď je vypnuté, zoznam škôl sa na stránke nezobrazí. Nevyplnená hodnota znamená zobraziť.',
    }),
    defineField({
      name: 'listTitle',
      title: 'Nadpis zoznamu',
      type: 'string',
      description: 'Nadpis nad zoznamom škôl. Keď je prázdny, použije sa „Podporené školy:“.',
    }),
    defineField({
      name: 'mapPoints',
      title: 'Školy (body na mape)',
      type: 'array',
      of: [defineArrayMember({ type: 'mapPoint' })],
    }),
  ],
  preview: {
    prepare() {
      return { title: 'Generátor hodnôt' };
    },
  },
});
