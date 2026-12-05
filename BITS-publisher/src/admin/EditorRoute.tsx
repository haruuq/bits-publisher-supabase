import { useParams } from "react-router-dom";
import EditorPage from "./EditorPage";

/** Remounts the editor when the article id changes so no state leaks between articles. */
export default function EditorRoute() {
  const { id } = useParams<{ id: string }>();
  return <EditorPage key={id ?? "new"} />;
}
