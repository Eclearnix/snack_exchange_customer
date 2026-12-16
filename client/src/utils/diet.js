const NON_VEG_REGEX =
  /\b(non[\s\-–—/]*veg|chicken|egg|eggs|mutton|fish|prawn|prawns|shrimp|crab|lobster|squid|calamari|meat|beef|pork|bacon|ham|salami|sausage|pepperoni|keema|omelette|omlet|wings|drumstick|lollipop|lollypop|tuna|salmon|anchovy|turkey|duck|lamb)\b/i;

export const isNonVegProduct = (product) => {
  if (product?.isVeg === false) return true;
  const diet = String(product?.dietType || '').trim().toLowerCase();
  if (diet.includes('non')) return true;
  const text = `${product?.name || ''} ${product?.description || ''}`.toLowerCase();
  if (NON_VEG_REGEX.test(text)) return true;
  if (product?.isVeg === true || diet === 'veg') return false;
  return false;
};

export const MRP_SUBCATEGORIES = [
  { key: 'water_bottles', label: 'Water Bottles' },
  { key: 'sodas', label: 'Sodas' },
  { key: 'kulfi', label: 'Kulfi' },
];

export const getMrpSubcategory = (product) => {
  const text = `${product?.name || ''} ${product?.description || ''}`.toLowerCase();
  if (/kulfi/i.test(text)) return 'kulfi';
  if (/water\s*bottle|\bwater\b/i.test(text)) return 'water_bottles';
  if (/soda|goli\s*soda|campa|cola|fizz|drink/i.test(text)) return 'sodas';
  return 'other';
};

export const isSodaAddonOrReorderVariant = (product) => {
  const isSoda =
    product?.inventoryMode === 'soda_tank' ||
    String(product?.category || '').trim().toLowerCase() === 'planet sodas';
  if (!isSoda) return false;
  return /[-\s]*(add[-\s]*on|re[-\s]*order|reorder)\s*$/i.test(String(product?.name || ''));
};
