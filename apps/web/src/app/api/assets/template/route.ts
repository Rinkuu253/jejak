import { proxyDownload } from "@/lib/download";

export const GET = (req: Request) => proxyDownload(req, "/assets/template");
