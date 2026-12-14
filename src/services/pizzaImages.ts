import { PizzaItem } from '../types';

const HERO_DUPLICATE_IMAGE = '/src/assets/images/hero_artisan_pizza_1796892872890.jpg';
const DIAVOLA_DEDICATED_IMAGE = '/src/assets/images/pizza_diavola_fire_1797079601230.jpg';

export function resolvePizzaImage(pizza: Pick<PizzaItem, 'slug' | 'image'>): string {
  if (pizza.slug === 'diavola-calabrian-fire' && pizza.image === HERO_DUPLICATE_IMAGE) {
    return DIAVOLA_DEDICATED_IMAGE;
  }
  return pizza.image;
}
