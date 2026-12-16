const NON_VEG_REGEX =
  /\b(non[\s\-–—/]*veg|chicken|egg|eggs|mutton|fish|prawn|prawns|shrimp|crab|lobster|squid|calamari|meat|beef|pork|bacon|ham|salami|sausage|pepperoni|keema|omelette|omlet|wings|drumstick|lollipop|lollypop|tuna|salmon|anchovy|turkey|duck|lamb)\b/i;

export const isNonVegProduct = (product) => {
  if (typeof product?.isVeg === 'boolean') return !product.isVeg;
  const diet = String(product?.dietType || '').trim().toLowerCase();
  if (diet.includes('non')) return true;
  if (diet === 'veg') return false;
  const text = `${product?.name || ''} ${product?.description || ''}`.toLowerCase();
  return NON_VEG_REGEX.test(text);
};
