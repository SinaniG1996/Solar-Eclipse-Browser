import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { getLatLngFromGoogleShareLink } from "./src/services/googleMapsService";

function googleMapsApiMiddleware() {
  async function handleLatLngRequest(
    req: { url?: string },
    res: {
      statusCode: number;
      setHeader: (key: string, value: string) => void;
      end: (body: string) => void;
    }
  ) {
    try {
      const fullUrl = new URL(req.url || "", "http://localhost");
      const link = fullUrl.searchParams.get("url");

      if (!link) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Missing query parameter: url" }));
        return;
      }

      const result = await getLatLngFromGoogleShareLink(link);
      if (!result) {
        res.statusCode = 422;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Could not extract latitude/longitude" }));
        return;
      }

      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(result));
    } catch (error) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          error: error instanceof Error ? error.message : "Unexpected server error",
        })
      );
    }
  }

  return {
    name: "google-maps-api-middleware",
    configureServer(server: {
      middlewares: {
        use: (
          route: string,
          handler: (
            req: { url?: string },
            res: {
              statusCode: number;
              setHeader: (key: string, value: string) => void;
              end: (body: string) => void;
            }
          ) => void
        ) => void;
      };
    }) {
      server.middlewares.use("/api/google-link-latlng", handleLatLngRequest);
    },
    configurePreviewServer(server: {
      middlewares: {
        use: (
          route: string,
          handler: (
            req: { url?: string },
            res: {
              statusCode: number;
              setHeader: (key: string, value: string) => void;
              end: (body: string) => void;
            }
          ) => void
        ) => void;
      };
    }) {
      server.middlewares.use("/api/google-link-latlng", handleLatLngRequest);
    },
  };
}

export default defineConfig({
  plugins: [react(), googleMapsApiMiddleware()],
});