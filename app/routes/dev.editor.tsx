import { useLoaderData } from "react-router";
import { EditorWorkspace } from "../components/editor-workspace";
import { skeletonDocument } from "../lib/skeletons";

/** Local-only full editor (same UI as /editor/:id). 404 in production. */
export function loader() {
  if (process.env.NODE_ENV === "production") {
    throw new Response("Not found", { status: 404 });
  }
  const document = skeletonDocument("game_quiz_email_sms", "local-preview", "Welcome offer");
  return {
    name: document.name,
    document,
    savedAt: null,
    revisions: [],
    triggers: [],
    importRemaining: 0,
  };
}

export default function DevEditor() {
  const data = useLoaderData<typeof loader>();
  return <EditorWorkspace data={data} persist={false} />;
}
