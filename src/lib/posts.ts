/**
 * My writing: site.standard.document records in my publication, plus a few
 * documents I wrote for other publications. Read on demand; pages that use
 * this are cached at the edge (see routeRules in astro.config.mjs), so there
 * is deliberately no in-memory cache here that could go stale in a Worker.
 */
import type { Did, ResourceUri } from "@atcute/lexicons";
import * as v from "@atcute/lexicons/validations";
import { SiteStandardDocument, SiteStandardPublication } from "@atcute/standard-site";

import { DID, EXTERNAL_POSTS, PUBLICATION_URI } from "../site";
import {
  clientFor,
  getRecord,
  listRecords,
  parseAtUri,
  resolvePds,
  rkeyOf,
  type Entry,
} from "./atproto";
import { isLeafletContent, toNodes, toPlaintext, type LeafletNode } from "./leaflet";

/** Enough to list a post, without parsing its content. */
export interface PostSummary {
  rkey: string;
  uri: ResourceUri;
  title: string;
  description?: string;
  publishedAt: Date;
  /** Written for someone else's publication. */
  isExternal: boolean;
}

export interface Post extends PostSummary {
  /** Repo the document lives in; blobs are served from here. */
  did: Did;
  updatedAt?: Date;
  nodes: LeafletNode[];
  plaintext: string;
  /** Where the post lives on its publication's own site. */
  originalUrl: string;
}

type Document = SiteStandardDocument.Main;

/** A single post by record key, or `null` if there's no such post. */
export async function getPost(rkey: string): Promise<Post | null> {
  const external = EXTERNAL_POSTS.find((uri) => rkeyOf(uri) === rkey);

  if (external) return loadExternalPost(external);

  const [publication, document] = await Promise.all([
    getRecord(PUBLICATION_URI, SiteStandardPublication.mainSchema),
    getRecord(`at://${DID}/site.standard.document/${rkey}`, SiteStandardDocument.mainSchema),
  ]);

  if (!publication || document?.value.site !== PUBLICATION_URI) return null;

  return toPost(document, publication.value, false);
}

export async function getLatestPost(): Promise<PostSummary | undefined> {
  const [latest] = await getPosts();

  return latest;
}

export function readingTime(text: string): string {
  const words = text.split(/\s+/).filter(Boolean).length;

  return `${Math.max(1, Math.round(words / 200))} min read`;
}

/** All posts, newest first, without parsing their content. Cheap enough for list pages. */
export async function getPosts(): Promise<PostSummary[]> {
  const [documents, external] = await Promise.all([
    listOwnDocuments(),
    Promise.all(EXTERNAL_POSTS.map(loadExternalSummary)),
  ]);

  return newestFirst([
    ...documents.flatMap((entry) =>
      isLeafletDocument(entry.value) ? [toSummary(entry, false)] : [],
    ),
    ...external,
  ]);
}

/** All posts with their content, newest first. Only the RSS feed needs this. */
export async function getFullPosts(): Promise<Post[]> {
  const [publication, documents, external] = await Promise.all([
    getRecord(PUBLICATION_URI, SiteStandardPublication.mainSchema),
    listOwnDocuments(),
    Promise.all(EXTERNAL_POSTS.map(loadExternalPost)),
  ]);

  if (!publication) throw new Error(`Publication ${PUBLICATION_URI} not found`);

  return newestFirst([
    ...documents.map((entry) => toPost(entry, publication.value, false)),
    ...external,
  ]);
}

async function listOwnDocuments(): Promise<Entry<Document>[]> {
  const documents = await listRecords(
    "site.standard.document",
    SiteStandardDocument.mainSchema,
    1000,
  );

  return documents.filter((entry) => entry.value.site === PUBLICATION_URI);
}

function newestFirst<T extends PostSummary>(posts: (T | null)[]): T[] {
  return posts
    .filter((post): post is T => post !== null)
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}

/** Only the content's type, so lists can skip validating every block. */
const leafletContentType = v.object({ $type: v.literal("pub.leaflet.content") });

/** A shallow check; the full content is only validated when a post is rendered. */
function isLeafletDocument(document: Document): boolean {
  return v.is(leafletContentType, document.content);
}

function toSummary(entry: Entry<Document>, isExternal: boolean): PostSummary {
  return {
    rkey: entry.rkey,
    uri: entry.uri,
    title: entry.value.title,
    description: entry.value.description || undefined,
    publishedAt: new Date(entry.value.publishedAt),
    isExternal,
  };
}

async function externalDocument(uri: string) {
  const parsed = parseAtUri(uri);

  if (!parsed) return null;
  const client = clientFor(await resolvePds(parsed.repo));

  // SAFETY: parseAtUri checked the DID, collection and record key above.
  return getRecord(uri as ResourceUri, SiteStandardDocument.mainSchema, client);
}

// The archive, homepage and card builder need neither the publication nor a block tree.
async function loadExternalSummary(uri: string) {
  try {
    const entry = await externalDocument(uri);

    return entry && isLeafletDocument(entry.value) ? toSummary(entry, true) : null;
  } catch (error) {
    console.warn("Skipping external document", uri, error);

    return null;
  }
}

async function loadExternalPost(uri: string): Promise<Post | null> {
  try {
    const document = await externalDocument(uri);

    if (!document) return null;
    const publicationRepo = parseAtUri(document.value.site)?.repo;

    if (!publicationRepo) return null;

    const publication = await getRecord(
      // SAFETY: `site` is validated as a URI; getRecord rejects anything that isn't an AT URI.
      document.value.site as ResourceUri,
      SiteStandardPublication.mainSchema,
      clientFor(await resolvePds(publicationRepo)),
    );

    if (!publication) return null;

    return toPost(document, publication.value, true);
  } catch (error) {
    console.warn(`Skipping external post ${uri}:`, error);

    return null;
  }
}

function toPost(
  entry: Entry<Document>,
  publication: SiteStandardPublication.Main,
  isExternal: boolean,
): Post | null {
  const { value: document, uri, rkey } = entry;
  const did = parseAtUri(uri)?.repo;

  if (!did || !isLeafletContent(document.content)) {
    console.warn(`Skipping ${uri}: not a Leaflet document`);

    return null;
  }

  const nodes = toNodes(document.content, did);

  return {
    ...toSummary(entry, isExternal),
    did,
    updatedAt: document.updatedAt ? new Date(document.updatedAt) : undefined,
    nodes,
    plaintext: document.textContent ?? toPlaintext(nodes),
    originalUrl: new URL(document.path ?? `/${rkey}`, publication.url).toString(),
  };
}
