import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="space-y-2.5 text-[13px] leading-relaxed text-t2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="display mt-3 mb-1 text-base font-medium text-t1 first:mt-0">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="display mt-3 mb-1 text-[15px] font-medium text-t1 first:mt-0">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="display mt-2.5 mb-1 text-sm font-medium text-t1 first:mt-0">{children}</h3>
          ),
          p: ({ children }) => <p className="leading-relaxed text-t2">{children}</p>,
          strong: ({ children }) => <strong className="font-medium text-chalk">{children}</strong>,
          em: ({ children }) => <em className="italic text-moss-80">{children}</em>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1.5 pl-4 marker:text-signal">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1.5 pl-4 marker:text-signal">{children}</ol>
          ),
          li: ({ children }) => <li className="pl-0.5 text-t2">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-signal pl-3 text-xs text-moss-80">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-3 border-divider" />,
          code: ({ className, children }) => {
            const isBlock = Boolean(className);
            if (isBlock) {
              return (
                <code className="mono block overflow-x-auto rounded-input border border-line bg-void p-3 text-[11px] text-t1">
                  {children}
                </code>
              );
            }
            return (
              <code className="mono rounded-[4px] border border-line bg-card px-1.5 py-0.5 text-[11px] text-lime">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-2 overflow-x-auto">{children}</pre>,
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto rounded-input border border-line bg-void">
              <table className="w-full border-collapse text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-divider bg-card text-[10px] uppercase tracking-[0.06em] text-ash">
              {children}
            </thead>
          ),
          tbody: ({ children }) => <tbody className="divide-y divide-line">{children}</tbody>,
          th: ({ children }) => <th className="px-3 py-2 font-medium">{children}</th>,
          td: ({ children }) => <td className="mono px-3 py-2 text-[11px] text-t1">{children}</td>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-signal underline underline-offset-2 hover:text-lime"
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
