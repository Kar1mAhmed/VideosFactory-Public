// A text file of a package, shown as it is. Cached by its URL, so going back to a file is instant.
import { useQuery } from "../../../lib/query";
import { QueryState, SkeletonText } from "../../../ui";
import { readPackageText } from "../api";

export interface FileTextProps {
  url: string;
}

export function FileText({ url }: FileTextProps) {
  const text = useQuery(`file:${url}`, () => readPackageText(url));
  return (
    <QueryState query={text} skeleton={<SkeletonText lines={8} />}>
      {(t) => (
        <pre className="pre source-file-text" dir="auto">
          {t}
        </pre>
      )}
    </QueryState>
  );
}
