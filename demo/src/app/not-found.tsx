import { Header, Page } from '@/components/header';
import { Notice } from '@/components/notice';

export default function NotFound() {
  return (
    <Page>
      <Header />
      <Notice title="We can’t find that page">
        The link may be old, or typed wrong.
      </Notice>
    </Page>
  );
}
