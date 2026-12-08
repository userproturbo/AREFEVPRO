import "server-only";
import { cache } from "react";
import { getDatabase } from "../server/db";
import { createPublicCatalog } from "../server/public-catalog";

const catalog = createPublicCatalog(getDatabase);

export const getSections = cache(catalog.getSections);
export const getSection = cache(catalog.getSection);
export const getPosts = cache(catalog.getPosts);
export const getPost = cache(catalog.getPost);
export const searchPosts = catalog.searchPosts;
