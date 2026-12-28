export function getLicenseExpiryStatus(value?: string | null): 'Valid' | 'Expiring soon' | 'Expired' | null {
  if (!value) return null;
  const expiry = new Date(value);
  if (Number.isNaN(expiry.getTime())) return null;
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' });
  const toManilaDay = (date: Date) => {
    const parts = formatter.formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(item => item.type === type)?.value || 0);
    return Date.UTC(part('year'), part('month') - 1, part('day'));
  };
  const daysUntilExpiry = Math.floor((toManilaDay(expiry) - toManilaDay(new Date())) / 86_400_000);
  if (daysUntilExpiry < 0) return 'Expired';
  if (daysUntilExpiry <= 30) return 'Expiring soon';
  return 'Valid';
}
