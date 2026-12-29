import { Modal } from './ui'

/** Pop-up “Tem certeza?” ao sair de um documento com alterações não salvas */
export default function LeaveConfirm({ onStay, onLeave, onSave, what = 'documento' }: { onStay: () => void; onLeave: () => void; onSave?: () => void; what?: string }) {
  return (
    <Modal title="Sair sem salvar?" onClose={onStay} footer={<>
      <button className="btn btn-ghost" onClick={onLeave}>Sair sem salvar</button>
      <button className="btn btn-outline" onClick={onStay} autoFocus>Continuar editando</button>
      {onSave && <button className="btn btn-primary" onClick={onSave}>Salvar e sair</button>}
    </>}>
      <p>Você alterou este {what} e ainda não salvou. Se sair agora, as alterações serão perdidas.</p>
    </Modal>
  )
}
