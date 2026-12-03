import { getAuthSnapshot } from '../../core/auth/auth-store';
import { ROUTES, isOnboardingRoute, onboardingReturnRoute } from '@rb/config/routes';
import { supabase } from '../../core/supabase/client';
import './edit-profile.css';

type ProfileDraft = {
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  website_url: string | null;
  instagram_url: string | null;
  youtube_url: string | null;
  tiktok_url: string | null;
  facebook_url: string | null;
  snapchat_url: string | null;
  favorite_section: string | null;
  rich_level: number | null;
  rank_title: string | null;
  has_profile_identity?: boolean | null;
  onboarding_state?: string | null;
};

type SaveResult = {
  saved?: boolean;
  profile?: {
    username?: string;
    display_name?: string;
    avatar_url?: string | null;
    banner_url?: string | null;
  };
};

type CleanupHost = Window & { __rbPageCleanup?: (() => void | Promise<void>) | null };

const PROFILE_COLUMNS = 'username,display_name,bio,avatar_url,banner_url,website_url,instagram_url,youtube_url,tiktok_url,facebook_url,snapchat_url,favorite_section,rich_level,rank_title';
const ONBOARDING_PROFILE_COLUMNS = `${PROFILE_COLUMNS},has_profile_identity,onboarding_state` as const;
const FAVORITE_SECTIONS = ['portal', 'feed', 'gallery', 'live', 'watch', 'music', 'podcast', 'radio', 'sports', 'store', 'gaming', 'meta', 'profile'];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const OWNER = 'rich-bizness-edit-profile-v2';

const esc = (value: string | null | undefined): string => (value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] ?? character);
const field = (form: HTMLFormElement, name: string): string | null => {
  const value = new FormData(form).get(name)?.toString().trim() ?? '';
  return value || null;
};
const normalizeUsername = (value: string | null): string => String(value ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 30);
const optionalUrl = (value: string | null, label: string): string | null => {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error();
    return url.toString();
  } catch {
    throw new Error(`${label} must be a complete http:// or https:// link.`);
  }
};

async function uploadProfileAsset(userId: string, bucket: 'avatars' | 'profile-banners', file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Only image files are allowed.');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Image must be 8 MB or smaller.');
  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const role = bucket === 'avatars' ? 'avatar' : 'banner';
  const path = `${userId}/${role}.${extension}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '31536000',
    contentType: file.type,
    upsert: true
  });
  if (error) throw error;
  const publicUrl = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  return `${publicUrl}?v=${Date.now()}`;
}

export async function mount(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app mount');
  const mountEpoch = root.dataset.pageEpoch ?? '';
  let destroyed = false;
  const isCurrent = () => !destroyed && root.dataset.pageOwner === OWNER && root.dataset.pageEpoch === mountEpoch;

  const user = getAuthSnapshot().user;
  const onboarding=isOnboardingRoute(location.pathname,location.search);
  const destination=onboardingReturnRoute(new URLSearchParams(location.search).get('next'));
  if (!user) {
    const requested=onboarding?location.pathname+location.search+location.hash:ROUTES.editProfile;
    location.replace(`/tap-in.html?next=${encodeURIComponent(requested)}`);
    return;
  }

  // Keep both projections literal so PostgREST's type parser can infer each row.
  const { data, error } = onboarding
    ? await supabase.from('profiles').select(ONBOARDING_PROFILE_COLUMNS).eq('id', user.id).single()
    : await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', user.id).single();
  if (!isCurrent()) return;
  if (error) { root.innerHTML='<main class="edit-profile-shell"><h1>Identity unavailable</h1><p role="status">Your saved profile could not be loaded. No changes have been made.</p><button type="button" id="retryIdentity">Retry connection</button><a href="/profile.html">Return to Profile</a></main>';root.querySelector<HTMLButtonElement>('#retryIdentity')!.onclick=()=>location.reload();return; }
  const profile = data as ProfileDraft;
  if (onboarding && profile.has_profile_identity === true && profile.onboarding_state === 'complete') {
    location.replace(destination);
    return;
  }
  const avatarFallback = '/brand/icons/profile-placeholder.svg';
  const avatarInitial = profile.avatar_url || avatarFallback;
  const bannerInitial = profile.banner_url || '/images/brand/Avatar-hero-Banner.png.jpeg';

  root.innerHTML = `<main class="edit-profile-shell">
    <div class="edit-profile-atmosphere" aria-hidden="true"><i></i><i></i><i></i></div>
    <header class="edit-profile-header">
      <a href="${ROUTES.profile}" aria-label="Back to profile">←</a>
      <div><p>RICH BIZNESS IDENTITY ENGINE</p><h1>${onboarding?'Complete Rich ID':'Edit Profile'}</h1></div>
      <span id="saveState">READY</span>
    </header>

    <form id="profileForm" class="edit-profile-form" novalidate>
      <section class="edit-profile-media">
        <label class="banner-picker" id="bannerPreview" style="background-image:url('${esc(bannerInitial)}')">
          <input id="bannerFile" type="file" accept="image/*" hidden>
          <span>CHANGE BANNER</span>
        </label>
        <label class="avatar-picker">
          <img id="avatarPreview" src="${esc(avatarInitial)}" alt="Profile avatar preview">
          <input id="avatarFile" type="file" accept="image/*" hidden>
          <span>CHANGE AVATAR</span>
        </label>
        <div class="identity-preview">
          <small>LIVE IDENTITY PREVIEW</small>
          <strong id="previewName">${esc(profile.display_name || 'Rich Bizness User')}</strong>
          <span id="previewHandle">@${esc(profile.username || 'rich_user')}</span>
          <em>${esc(profile.rank_title || 'Biz Legend')} · Level ${profile.rich_level ?? 1}</em>
        </div>
      </section>

      <section class="identity-progress" aria-label="Profile completion">
        <div><small>IDENTITY COMPLETION</small><strong id="completionValue">0%</strong></div>
        <div class="identity-progress-track"><i id="completionBar"></i></div>
        <p id="completionHint">Complete your public identity and connected presence.</p>
      </section>

      <section class="identity-shortcuts">
        <a href="${ROUTES.avatar}"><strong>AVATAR SELECTOR</strong><small>Choose your character</small></a>
        <a href="${ROUTES.avatarCharacters}"><strong>3D AVATAR LOBBY</strong><small>Enter the character world</small></a>
        <a href="${ROUTES.settings}"><strong>IDENTITY SETTINGS</strong><small>Privacy, alerts and controls</small></a>
      </section>

      <section class="edit-profile-section">
        <header><small>CORE IDENTITY</small><h2>Public profile</h2><p>Your name, handle and bio power Profile, Meta, Live, Gaming and creator surfaces.</p></header>
        <div class="edit-profile-grid">
          <label><span>DISPLAY NAME</span><input name="display_name" maxlength="60" required value="${esc(profile.display_name)}"></label>
          <label><span>USERNAME</span><input name="username" minlength="3" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(profile.username)}"><small>3–30 lowercase letters, numbers or underscores</small></label>
          <label class="wide"><span>BIO</span><textarea name="bio" maxlength="300" rows="4">${esc(profile.bio)}</textarea><small id="bioCount">${profile.bio?.length ?? 0}/300</small></label>
          <label><span>FAVORITE SECTION</span><select name="favorite_section">${FAVORITE_SECTIONS.map((section) => `<option value="${section}"${profile.favorite_section === section ? ' selected' : ''}>${section.toUpperCase()}</option>`).join('')}</select></label>
        </div>
      </section>

      <section class="edit-profile-section">
        <header><small>CONNECTED PRESENCE</small><h2>Links and socials</h2><p>Only complete http:// or https:// links are saved.</p></header>
        <div class="edit-profile-grid social-grid">
          <label><span>WEBSITE</span><input name="website_url" inputmode="url" placeholder="https://" value="${esc(profile.website_url)}"></label>
          <label><span>INSTAGRAM</span><input name="instagram_url" inputmode="url" placeholder="https://" value="${esc(profile.instagram_url)}"></label>
          <label><span>YOUTUBE</span><input name="youtube_url" inputmode="url" placeholder="https://" value="${esc(profile.youtube_url)}"></label>
          <label><span>TIKTOK</span><input name="tiktok_url" inputmode="url" placeholder="https://" value="${esc(profile.tiktok_url)}"></label>
          <label><span>FACEBOOK</span><input name="facebook_url" inputmode="url" placeholder="https://" value="${esc(profile.facebook_url)}"></label>
          <label><span>SNAPCHAT</span><input name="snapchat_url" inputmode="url" placeholder="https://" value="${esc(profile.snapchat_url)}"></label>
        </div>
      </section>

      <div class="edit-profile-save-zone">
        <p id="formMessage" class="form-message" role="status" aria-live="polite">Profile, Meta avatar and Rich ID will sync together.</p>
        <button id="saveButton" class="save-profile-button" type="submit">${onboarding?'COMPLETE RICH ID':'SAVE IDENTITY'}</button>
      </div>
    </form>
    ${onboarding ? '' : '<details id="learningPreferences" class="edit-profile-form"><summary>Private learning preferences</summary><div></div></details>'}
  </main>`;
  const preferences = root.querySelector<HTMLDetailsElement>('#learningPreferences');
  if (preferences && location.hash === '#learningPreferences') preferences.open = true;
  preferences?.addEventListener('toggle', async () => {
    if (!preferences.open || preferences.dataset.loaded) return;
    preferences.dataset.loaded = 'true';
    const { mountLearningPreferences } = await import('../../pages/worlds/academy');
    if (isCurrent()) void mountLearningPreferences(preferences.querySelector('div')!, user.id);
  });

  const form = root.querySelector<HTMLFormElement>('#profileForm')!;
  const avatarFile = root.querySelector<HTMLInputElement>('#avatarFile')!;
  const bannerFile = root.querySelector<HTMLInputElement>('#bannerFile')!;
  const avatarPreview = root.querySelector<HTMLImageElement>('#avatarPreview')!;
  const bannerPreview = root.querySelector<HTMLElement>('#bannerPreview')!;
  const previewName = root.querySelector<HTMLElement>('#previewName')!;
  const previewHandle = root.querySelector<HTMLElement>('#previewHandle')!;
  const message = root.querySelector<HTMLElement>('#formMessage')!;
  const saveState = root.querySelector<HTMLElement>('#saveState')!;
  const saveButton = root.querySelector<HTMLButtonElement>('#saveButton')!;
  const bio = form.elements.namedItem('bio') as HTMLTextAreaElement;
  const displayNameInput = form.elements.namedItem('display_name') as HTMLInputElement;
  const usernameInput = form.elements.namedItem('username') as HTMLInputElement;
  const bioCount = root.querySelector<HTMLElement>('#bioCount')!;
  const completionValue = root.querySelector<HTMLElement>('#completionValue')!;
  const completionBar = root.querySelector<HTMLElement>('#completionBar')!;
  const completionHint = root.querySelector<HTMLElement>('#completionHint')!;

  let avatarUrl = profile.avatar_url;
  let bannerUrl = profile.banner_url;
  let avatarObjectUrl: string | null = null;
  let bannerObjectUrl: string | null = null;

  const updateCompletion = () => {
    if (!isCurrent()) return;
    const requiredChecks = [displayNameInput.value.trim(), normalizeUsername(usernameInput.value), bio.value.trim(), avatarUrl || avatarFile.files?.[0]?.name, bannerUrl || bannerFile.files?.[0]?.name];
    const socialNames = ['website_url', 'instagram_url', 'youtube_url', 'tiktok_url', 'facebook_url', 'snapchat_url'];
    const socialChecks = socialNames.map((name) => field(form, name));
    const completed = [...requiredChecks, ...socialChecks].filter(Boolean).length;
    const total = requiredChecks.length + socialChecks.length;
    const percent = Math.round((completed / total) * 100);
    completionValue.textContent = `${percent}%`;
    completionBar.style.width = `${percent}%`;
    completionHint.textContent = percent >= 90 ? 'Your Rich Bizness identity is fully connected.' : percent >= 60 ? 'Strong identity. Add more connected presence to finish it.' : 'Complete your public identity and connected presence.';
  };
  const markUnsaved = () => {
    if (!isCurrent()) return;
    if (saveState.textContent !== 'SAVING') saveState.textContent = 'UNSAVED';
    updateCompletion();
  };
  const replaceObjectUrl = (current: string | null, file: File): string => {
    if (current) URL.revokeObjectURL(current);
    return URL.createObjectURL(file);
  };
  const refreshIdentityPreview = () => {
    if (!isCurrent()) return;
    previewName.textContent = displayNameInput.value.trim() || 'Rich Bizness User';
    previewHandle.textContent = `@${normalizeUsername(usernameInput.value) || 'rich_user'}`;
  };

  avatarFile.onchange = () => {
    const file = avatarFile.files?.[0];
    if (!file || !isCurrent()) return;
    avatarObjectUrl = replaceObjectUrl(avatarObjectUrl, file);
    avatarPreview.src = avatarObjectUrl;
    markUnsaved();
  };
  bannerFile.onchange = () => {
    const file = bannerFile.files?.[0];
    if (!file || !isCurrent()) return;
    bannerObjectUrl = replaceObjectUrl(bannerObjectUrl, file);
    bannerPreview.style.backgroundImage = `url("${bannerObjectUrl}")`;
    markUnsaved();
  };
  bio.oninput = () => { if (!isCurrent()) return; bioCount.textContent = `${bio.value.length}/300`; markUnsaved(); };
  displayNameInput.oninput = () => { refreshIdentityPreview(); markUnsaved(); };
  usernameInput.oninput = () => {
    if (!isCurrent()) return;
    const normalized = normalizeUsername(usernameInput.value);
    if (usernameInput.value !== normalized) usernameInput.value = normalized;
    refreshIdentityPreview();
    markUnsaved();
  };
  form.addEventListener('input', markUnsaved);

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (saveButton.disabled || !isCurrent()) return;
    saveButton.disabled = true;
    saveState.textContent = 'SAVING';
    form.inert=true;
    message.textContent = 'Synchronizing your Rich Bizness identity…';

    try {
      const username = normalizeUsername(field(form, 'username'));
      const displayName = field(form, 'display_name');
      if (!/^[a-z0-9_]{3,30}$/.test(username)) throw new Error('Username must be 3–30 lowercase letters, numbers, or underscores.');
      if (!displayName) throw new Error('Display name is required.');

      const avatar = avatarFile.files?.[0];
      const banner = bannerFile.files?.[0];
      const payload = {
        p_username: username,
        p_display_name: displayName,
        p_bio: field(form, 'bio'),
        p_avatar_url: avatarUrl,
        p_banner_url: bannerUrl,
        p_favorite_section: field(form, 'favorite_section') ?? 'portal',
        p_website_url: optionalUrl(field(form, 'website_url'), 'Website'),
        p_instagram_url: optionalUrl(field(form, 'instagram_url'), 'Instagram'),
        p_youtube_url: optionalUrl(field(form, 'youtube_url'), 'YouTube'),
        p_tiktok_url: optionalUrl(field(form, 'tiktok_url'), 'TikTok'),
        p_facebook_url: optionalUrl(field(form, 'facebook_url'), 'Facebook'),
        p_snapchat_url: optionalUrl(field(form, 'snapchat_url'), 'Snapchat')
      };

      if (avatar) avatarUrl = await uploadProfileAsset(user.id, 'avatars', avatar);
      if (!isCurrent()) return;
      if (banner) bannerUrl = await uploadProfileAsset(user.id, 'profile-banners', banner);
      if (!isCurrent()) return;
      payload.p_avatar_url=avatarUrl;payload.p_banner_url=bannerUrl;
      const { data: saved, error: saveError } = await supabase.rpc('rb_save_profile_identity', payload);
      if (!isCurrent()) return;
      if (saveError) throw saveError;
      const result = (saved ?? {}) as SaveResult;
      if (!result.saved) throw new Error('Profile identity was not saved.');

      const { error: authError } = await supabase.auth.updateUser({
        data: {
          username,
          display_name: displayName,
          full_name: displayName,
          avatar_url: avatarUrl,
          banner_url: bannerUrl
        }
      });
      if (!isCurrent()) return;
      if (authError) throw new Error(`Profile saved, but Auth identity mirror needs retry: ${authError.message}`);

      avatarFile.value = '';
      bannerFile.value = '';
      if (avatarObjectUrl) URL.revokeObjectURL(avatarObjectUrl);
      if (bannerObjectUrl) URL.revokeObjectURL(bannerObjectUrl);
      avatarObjectUrl = null;
      bannerObjectUrl = null;
      if (avatarUrl) avatarPreview.src = avatarUrl;
      if (bannerUrl) bannerPreview.style.backgroundImage = `url("${bannerUrl}")`;
      message.textContent = 'Profile, Rich ID and Meta avatar are synchronized.';
      saveState.textContent = 'SAVED';
      updateCompletion();
      if (onboarding && getAuthSnapshot().user?.id===user.id) location.replace(destination);
    } catch (caught) {
      if (!isCurrent()) return;
      message.textContent = caught instanceof Error ? caught.message : 'Unable to save profile.';
      saveState.textContent = 'ERROR';
    } finally {
      if (isCurrent()) {form.inert=false;saveButton.disabled=false;}
    }
  };

  updateCompletion();

  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    form.removeEventListener('input', markUnsaved);
    avatarFile.onchange = null;
    bannerFile.onchange = null;
    bio.oninput = null;
    displayNameInput.oninput = null;
    usernameInput.oninput = null;
    form.onsubmit = null;
    if (avatarObjectUrl) URL.revokeObjectURL(avatarObjectUrl);
    if (bannerObjectUrl) URL.revokeObjectURL(bannerObjectUrl);
    avatarObjectUrl = null;
    bannerObjectUrl = null;
  };
  (window as CleanupHost).__rbPageCleanup = cleanup;
}