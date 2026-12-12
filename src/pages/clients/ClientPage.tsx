import ClientDetail from "./ClientDetail";
import { ClientSuggestions } from "./Suggestions";

export default function ClientPage() {
  return <ClientDetail extra={(c) => <ClientSuggestions clientId={c.id} />} />;
}
