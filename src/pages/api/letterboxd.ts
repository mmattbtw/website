import type { APIRoute } from "astro";
import { getFilm } from "../../lib/film";

export const prerender = false;

export const GET: APIRoute = async (context) => {
  try {
    return Response.json(await getFilm());
  } catch (error) {
    console.error("letterboxd:", error);
    context.cache.set(false);

    return Response.json(null, { status: 502 });
  }
};
