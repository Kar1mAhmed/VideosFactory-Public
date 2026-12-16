// The publishing feature's calls: social accounts and connect links, publications (queue, post
// now, cancel), posts recorded by hand, the platform checks and the rules registry. The only place
// a URL of this feature is written; a query key is the API path. Videos and projects are read through their own features.
import type { OkResponse } from "../../../../shared/contracts/common";
import type { VideoWithStateResponse } from "../../../../shared/contracts/media";
import type {
  ChannelHealthInput,
  ChannelHealthItemResponse,
  ChannelHealthResponse,
  ChannelIncidentInput,
  CheckListResponse,
  ConnectLinkCreated,
  ConnectLinkInput,
  ConnectLinkListResponse,
  ManualPostInput,
  PlatformRuleEditInput,
  PlatformRuleListResponse,
  PlatformRuleResponse,
  PublicationListResponse,
  PublicationResponse,
  PublicationsInput,
  SocialAccountInput,
  SocialAccountResponse,
  SocialAccountsResponse,
  SocialTokensInput,
  TikTokCreatorResponse,
} from "../../../../shared/contracts/publishing";
import type { Platform } from "../../../../shared/domain/platforms";
import { request } from "../../lib/http";

const q = encodeURIComponent;

// ---- keys ----

export const ACCOUNTS_KEY = "/social-accounts";
export const accountsKey = (projectId?: string) => (projectId ? `/social-accounts?project=${q(projectId)}` : ACCOUNTS_KEY);
export const CONNECT_LINKS_KEY = "/connect-links";
export const connectLinksKey = (projectId: string) => `/connect-links?project=${q(projectId)}`;
export const checksKey = (videoId: string) => `/videos/${videoId}/checks`;
export const CHANNEL_HEALTH_KEY = "/channel-health";
export const channelHealthKey = (projectId?: string) => (projectId ? `/channel-health?project=${q(projectId)}` : CHANNEL_HEALTH_KEY);
export const PLATFORM_RULES_KEY = "/platform-rules";
export const tiktokCreatorKey = (accountId: string) => `/social-accounts/${accountId}/tiktok-creator`;

// ---- reads ----

export const listSocialAccounts = (projectId?: string) => request<SocialAccountsResponse>("GET", accountsKey(projectId));
export const listConnectLinks = (projectId: string) => request<ConnectLinkListResponse>("GET", connectLinksKey(projectId)).then((r) => r.links);
export const getTikTokCreator = (accountId: string) => request<TikTokCreatorResponse>("GET", tiktokCreatorKey(accountId)).then((r) => r.creator);
export const listChecks = (videoId: string) => request<CheckListResponse>("GET", checksKey(videoId)).then((r) => r.checks);

// ---- checks ----

export const rerunChecks = (videoId: string) => request<CheckListResponse>("POST", checksKey(videoId)).then((r) => r.checks);
export const acknowledgeCheck = (videoId: string, platform: Platform) =>
  request<CheckListResponse>("POST", `/videos/${videoId}/checks/${platform}/ack`).then((r) => r.checks);

// ---- the rules registry ----

export const listPlatformRules = () => request<PlatformRuleListResponse>("GET", PLATFORM_RULES_KEY).then((r) => r.rules);
export const editPlatformRule = (uid: string, input: PlatformRuleEditInput) => request<PlatformRuleResponse>("PATCH", `/platform-rules/${uid}`, input);
export const approvePlatformRule = (uid: string) => request<PlatformRuleResponse>("POST", `/platform-rules/${uid}/approve`);
export const rejectPlatformRule = (uid: string) => request<PlatformRuleResponse>("POST", `/platform-rules/${uid}/reject`);

// ---- publications ----

export const queuePublications = (input: PublicationsInput) => request<PublicationListResponse>("POST", "/publications", input).then((r) => r.publications);
/** Uploads while the request is open. Answers the publication as the server left it. */
export const publishNow = (publicationId: string) => request<PublicationResponse>("POST", `/publications/${publicationId}/publish`).then((r) => r.publication);
export const cancelPublication = (publicationId: string) => request<OkResponse>("DELETE", `/publications/${publicationId}`);
export const recordManualPost = (videoId: string, input: ManualPostInput) =>
  request<VideoWithStateResponse>("POST", `/videos/${videoId}/manual-posts`, input).then((r) => r.video);
export const deleteManualPost = (manualId: string) => request<VideoWithStateResponse>("DELETE", `/manual-posts/${manualId}`).then((r) => r.video);

// ---- accounts and connect links ----

export const addSocialAccount = (input: SocialAccountInput) => request<SocialAccountResponse>("POST", "/social-accounts", input).then((r) => r.account);
export const saveSocialTokens = (accountId: string, input: SocialTokensInput) =>
  request<SocialAccountResponse>("POST", `/social-accounts/${accountId}/tokens`, input).then((r) => r.account);
export const moveSocialAccount = (accountId: string, projectId: string) =>
  request<SocialAccountResponse>("PATCH", `/social-accounts/${accountId}`, { projectId }).then((r) => r.account);
export const disconnectSocialAccount = (accountId: string) => request<OkResponse>("DELETE", `/social-accounts/${accountId}`);
export const createConnectLink = (input: ConnectLinkInput) => request<ConnectLinkCreated>("POST", "/connect-links", input);
export const revokeConnectLink = (linkId: string) => request<OkResponse>("DELETE", `/connect-links/${linkId}`);

// ---- channel health ----

export const listChannelHealth = (projectId?: string) => request<ChannelHealthResponse>("GET", channelHealthKey(projectId)).then((r) => r.channels);
export const updateChannelHealth = (accountId: string, input: ChannelHealthInput) =>
  request<ChannelHealthItemResponse>("PATCH", `/channel-health/${accountId}`, input).then((r) => r.channel);
export const addChannelIncident = (accountId: string, input: ChannelIncidentInput) =>
  request<ChannelHealthItemResponse>("POST", `/channel-health/${accountId}/incidents`, input).then((r) => r.channel);
export const resolveChannelIncident = (incidentId: string) =>
  request<ChannelHealthItemResponse>("POST", `/channel-incidents/${incidentId}/resolve`).then((r) => r.channel);

// ---- links the browser follows (sign-in flows leave the app and come back with query parameters) ----

export const googleConnectUrl = (projectId: string) => `/api/social-accounts/google/connect?project=${q(projectId)}`;
export const providerConnectUrl = (platform: Platform, projectId: string) => `/api/social-accounts/${platform}/connect?project=${q(projectId)}`;
