import { FullPageNotice } from '@/components/shared/notice';
import { TextLink } from '@/components/shared/text-link';

export default function NotFound() {
  return (
    <FullPageNotice title="Nothing’s showing here">
      <p>
        This page doesn’t exist or has moved.{' '}
        <TextLink href="/">Go to your dashboard</TextLink>
      </p>
    </FullPageNotice>
  );
}
