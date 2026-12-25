import type { useRouter } from 'next/navigation';

/** On to Paystack, or to a page of ours when the sample data answered. */
export const goToPayment = (
  router: ReturnType<typeof useRouter>,
  { authorizationUrl }: { authorizationUrl: string },
) => {
  if (authorizationUrl.startsWith('/')) router.push(authorizationUrl);
  else window.location.assign(authorizationUrl);
};
