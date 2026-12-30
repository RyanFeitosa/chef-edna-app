import { createPortal } from 'react-dom'
import { Modal } from './ui'

/** Pop-up “Tem certeza?” ao sair de um documento com alterações não salvas.
 *  Sai por um portal no <body> e fica acima de tudo: dentro do editor em tela cheia ele ficava preso na barra de cima. */
export default function LeaveConfirm({ onStay, onLeave, onSave, what = 'documento' }: { onStay: () => void; onLeave: () => void; onSave?: () => void; what?: string }) {
  return createPortal(
    <Modal top title="Sair sem salvar?" onClose={onStay} footer={<>
      <button className="btn btn-ghost" onClick={onLeave}>Sair sem salvar</button>
      <button className="btn btn-outline" onClick={onStay} autoFocus>Continuar editando</button>
      {onSave && <button className="btn btn-primary" onClick={onSave}>Salvar e sair</button>}
    </>}>
      <p>Você alterou este {what} e ainda não salvou. Se sair agora, as alterações serão perdidas.</p>
    </Modal>,
    document.body,
  )
}
