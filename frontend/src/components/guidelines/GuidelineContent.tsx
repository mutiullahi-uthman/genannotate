export default function GuidelineContent({
  content,
}: {
  content: string;
}) {
  return (
    <div className="space-y-2 text-sm leading-6 text-slate-700 dark:text-slate-200">
      {content.split(/\r?\n/).map((line, index) => {
        const heading = /^(#{1,3})\s+(.+)$/.exec(line);
        if (heading) {
          const Heading = heading[1].length === 1 ? "h2" : "h3";
          return (
            <Heading
              key={index}
              className="pt-2 text-base font-semibold text-foreground"
            >
              {heading[2]}
            </Heading>
          );
        }

        const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
        if (bullet) {
          return (
            <p key={index} className="pl-4">
              <span aria-hidden="true">• </span>
              {bullet[1]}
            </p>
          );
        }

        return line.trim() ? (
          <p key={index}>{line}</p>
        ) : (
          <div key={index} aria-hidden="true" className="h-1" />
        );
      })}
    </div>
  );
}
