/**
 * Every photo used by the app, keyed by semantic role.
 * Local public asset paths are organized for future Cloudinary CDN migration
 * (replacing path resolution here without touching page components).
 */
export const images = {
  smashBurger: "/images/products/smash-burger.jpg",
  hotCrunchBurger: "/images/products/hot-crunch-burger.jpg",
  pizza: "/images/products/pizza.jpg",
  margherita: "/images/products/margherita.jpg",
  paratha: "/images/products/paratha.jpg",
  chocoShake: "/images/products/choco-shake.jpg",
  periFries: "/images/products/peri-fries.jpg",
  chickenClub: "/images/products/chicken-club.jpg",
  chickenClubAlt: "/images/products/chicken-club-alt.jpg",
  paneerRoll: "/images/products/paneer-roll.jpg",
  kitchenChef: "/images/general/kitchen-chef.jpg",
  heroKitchen: "/images/general/kitchen-chef.jpg",
  heroBurger: "/images/hero/hero-burger.png",
  menuHeroDisplay: "/images/hero/display-menu.png",
  brandingTakeaway: "/images/branding/takeway.png",
  signInBurger: "/images/branding/sign-in_burger.png",
  // Static category showcase PNGs under public/images/categories/.
  categoryBreads: "/images/categories/breads-category.png",
  categoryPizza: "/images/categories/pizza-category.png",
  categoryBurgerAndSandwich: "/images/categories/burger-and-sandwich-category.png",
  categorySnacks: "/images/categories/snacks-category.png",
  categoryRolls: "/images/categories/rolls-category.png",
  categoryDrinks: "/images/categories/drinks-category.png",
  categoryMeals: "/images/categories/meals-category.png",
  categoryMaggie: "/images/categories/maggie-category.png",
  categoryBoiledEgg: "/images/categories/boiled-egg-category.png",
} as const;

export type ImageKey = keyof typeof images;
export type MediaSource = ImageKey | (string & {});

export function resolveImageUrl(source: MediaSource): string {
  if (Object.prototype.hasOwnProperty.call(images, source)) {
    return images[source as ImageKey];
  }
  const trimmed = typeof source === "string" ? source.trim() : "";
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  return "";
}
