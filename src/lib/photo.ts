import { storageMode } from './storage'
/** Tamanho máximo (px) das fotos novas: na pasta do computador cabem maiores; no celular, miniaturas menores */
export const photoMax = (pasta = 1000) => (storageMode() === 'pasta' ? pasta : Math.min(pasta, 640))
