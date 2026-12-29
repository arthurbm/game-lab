import { useControllerStore } from "@lab/controller/store";
import { Notice } from "@lab/ui/components/manual/notice";

/** O que fazer quando não há leitura. Não mostra nada com o controle ligado. */
export const ConnectionNotice = ({
  children,
  className,
}: {
  /** O que acontece com a tarefa em curso enquanto não há leitura. */
  children?: React.ReactNode;
  className?: string;
}) => {
  const connection = useControllerStore((state) => state.connection);
  if (connection.status === "connected") {
    return null;
  }
  if (connection.status === "connecting") {
    return (
      <Notice title="Procurando o controle" className={className} role="status">
        <p>Ligue o controle neste computador com um cabo USB.</p>
        {children}
      </Notice>
    );
  }
  switch (connection.reason) {
    case "not-found": {
      return (
        <Notice
          kind="attention"
          title="Nenhum controle encontrado"
          className={className}
          role="status"
        >
          <p>
            Ligue o DualShock 4 com um cabo USB que passe dados. Pelo cabo ele
            liga sozinho, mesmo com o botão PS morto.
          </p>
          <p>
            Já está no cabo? Troque de porta ou de cabo: muitos servem só para
            carregar. Esta página percebe sozinha quando ele aparecer.
          </p>
          {children}
        </Notice>
      );
    }
    case "unplugged": {
      return (
        <Notice
          kind="attention"
          title="O controle foi desconectado"
          className={className}
          role="status"
        >
          <p>
            Reconecte o cabo. Se ele cair de novo quando você mexe no plugue, a
            causa pode ser o cabo ou o conector do controle.
          </p>
          {children}
        </Notice>
      );
    }
    case "no-permission": {
      return (
        <Notice
          kind="danger"
          title="O sistema não deixou ler o controle"
          className={className}
          role="alert"
        >
          <p>
            O controle está ligado, mas o seu usuário não pode abrir os arquivos
            em <code className="type-reading text-sm">/dev/input</code>. Entre
            no grupo <code className="type-reading text-sm">input</code>, saia
            da sessão e entre de novo:
          </p>
          <pre className="overflow-x-auto border border-rule bg-background p-3 type-reading text-sm">
            sudo usermod -aG input $USER
          </pre>
          {children}
        </Notice>
      );
    }
    case "server": {
      return (
        <Notice
          kind="danger"
          title="O servidor do laboratório parou de responder"
          className={className}
          role="alert"
        >
          <p>
            Veja o terminal em que ele está rodando. A página volta a ler
            sozinha quando ele voltar.
          </p>
          {children}
        </Notice>
      );
    }
  }
};
