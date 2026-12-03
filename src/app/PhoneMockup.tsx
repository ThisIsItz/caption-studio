import {
  Bookmark,
  Camera,
  Disc3,
  Ellipsis,
  Forward,
  Heart,
  MessageCircle,
  Music,
  Search,
  Send,
} from 'lucide-react';
import React from 'react';
import {useMessages} from './i18n';

export type MockupLayout = 'none' | 'tiktok' | 'instagram';

type Props = {layout: Exclude<MockupLayout, 'none'>; isDragging: boolean};

const ActionCount: React.FC<{icon: React.ReactNode; count?: string}> = ({icon, count}) => (
  <div className="mockup-action">
    {icon}
    {count ? <span>{count}</span> : null}
  </div>
);

const ICON_PROPS = {className: 'mockup-icon', strokeWidth: 2};

export const PhoneMockup: React.FC<Props> = ({layout, isDragging}) => {
  const t = useMessages();
  const isTikTok = layout === 'tiktok';

  return (
    <div className={`phone-mockup layout-${layout} ${isDragging ? 'dragging' : ''}`} aria-hidden="true">
      <div className="mockup-top mockup-zone">
        {isTikTok ? (
          <>
            <span className="mockup-tab">{t.mockup.following}</span>
            <span className="mockup-tab active">{t.mockup.forYou}</span>
            <Search {...ICON_PROPS} />
          </>
        ) : (
          <>
            <strong className="mockup-title">{t.mockup.videos}</strong>
            <Camera {...ICON_PROPS} />
          </>
        )}
      </div>

      <div className="mockup-actions mockup-zone">
        {isTikTok ? <span className="mockup-avatar" /> : null}
        <ActionCount icon={<Heart {...ICON_PROPS} />} count="12,4K" />
        <ActionCount icon={<MessageCircle {...ICON_PROPS} />} count="318" />
        {isTikTok ? (
          <>
            <ActionCount icon={<Bookmark {...ICON_PROPS} />} count="1.024" />
            <ActionCount icon={<Forward {...ICON_PROPS} />} count="87" />
            <Disc3 {...ICON_PROPS} className="mockup-icon mockup-disc" />
          </>
        ) : (
          <>
            <ActionCount icon={<Send {...ICON_PROPS} />} count="87" />
            <ActionCount icon={<Ellipsis {...ICON_PROPS} />} />
            <span className="mockup-cover" />
          </>
        )}
      </div>

      <div className="mockup-info mockup-zone">
        <div className="mockup-user">
          {isTikTok ? null : <span className="mockup-avatar small" />}
          <strong>@{t.mockup.username}</strong>
          {isTikTok ? null : <span className="mockup-follow">{t.mockup.follow}</span>}
        </div>
        <p>{t.mockup.description}</p>
        <div className="mockup-music">
          <Music {...ICON_PROPS} className="mockup-icon small" />
          {t.mockup.sound}
        </div>
      </div>
    </div>
  );
};
