import HERO from '@/assets/hero-banquete.jpg'
import P_CARNES from '@/assets/fotos/carnes.jpg'
import P_PEIXES from '@/assets/fotos/peixes.jpg'
import P_AVES from '@/assets/fotos/aves.jpg'
import P_SUINOS from '@/assets/fotos/suinos.jpg'
import P_MASSAS from '@/assets/fotos/massas.jpg'
import P_PANQ from '@/assets/fotos/panquecas.jpg'
import P_SOPAS from '@/assets/fotos/sopas.jpg'
import E_CASAMENTO from '@/assets/fotos/casamento.jpg'
import E_COQUETEL from '@/assets/fotos/coquetel.jpg'
import E_ALMOCO from '@/assets/fotos/almoco.jpg'
import E_ANIV from '@/assets/fotos/aniversario.jpg'
import E_HAPPY from '@/assets/fotos/happy.jpg'
import E_BRUNCH from '@/assets/fotos/brunch.jpg'
import CHEF_BUFFET from '@/assets/fotos/chef-apresenta.jpg'

const img = (id: string, w = 800) => `https://images.unsplash.com/photo-${id}?w=${w}&h=${Math.round(w * 0.75)}&fit=crop&auto=format&q=80`
export const photo = img

export const HERO_IMG = HERO
export const EVENT_IMGS = [E_CASAMENTO, E_COQUETEL]
export const EVENT_PHOTOS = { almoco: E_ALMOCO, aniversario: E_ANIV, happy: E_HAPPY, brunch: E_BRUNCH }
export const CHEF_PHOTO = CHEF_BUFFET

// Pratos congelados: cardápio da Chef (PDF "Pratos congelados - Cardápio 2")
export const FROZEN_PLANS = [
  { id: 'completa', name: 'Diária completa', dishes: 10, people: 6, price: 1150 },
  { id: 'meia', name: 'Meia diária', dishes: 5, people: 6, price: 850 },
] as const
export const FROZEN_MENU: { cat: string; items: string[] }[] = [
  { cat: 'Carnes bovinas', items: ['Rosbife de filet mignon', 'Lagarto ao molho madeira', 'Bife à rolê', 'Rocambole de carne com peito de peru', 'Filet ao molho poivre', 'Medalhão ao molho de shitake e vinho', 'Maminha ao molho ferrugem', 'Escondidinho de carne seca com mandioquinha', 'Carré de vitela ao molho roti', 'Pernil de vitela', 'Pernil de cordeiro ao molho de vinho e ervas', 'Almôndegas (com ou sem recheio de queijo)', 'Kibe de forno (com ou sem recheio de ricota)', 'Cupim assado', 'Tender ao molho de abacaxi e marrasquino', 'Feijoada light', 'Hambúrguer de carne moída', 'Ragu de costela bovina', 'Ossobuco com legumes'] },
  { cat: 'Peixes', items: ['Salmão fresco ao molho de alho poró', 'Salmão fresco ao molho de alcaparras', 'Hambúrguer de peixe com legumes', 'Linguado recheado com salmão defumado ao molho de queijo', 'Robalo com crosta de ervas ao molho de maracujá', 'Bobó de camarão', 'Escondidinho de camarão', 'Bacalhau à lagareiro', 'Saint-Peter ao molho de espinafre', 'Brandade de bacalhau (suflê)'] },
  { cat: 'Aves', items: ['Escondidinho de frango com mandioquinha', 'Frango assado ao molho de laranja', 'Rocambole de frango com queijo e ervas', 'Fricassê de frango', 'Torta de frango com legumes', 'Frango ao curry com cubos de maçã', 'Peito de peru recheado com damasco', 'Arroz de pato com chips de linguiça portuguesa', 'Galinhada', 'Hambúrguer de frango com legumes', 'Frango xadrez'] },
  { cat: 'Suínos', items: ['Pernil suíno ao molho de tangerina', 'Lombo suíno (com ou sem recheio de damasco, ameixa ou linguiça calabresa)'] },
  { cat: 'Massas', items: ['Quiche de alho poró com queijo', 'Quiche de tomate seco com queijo', 'Quiche de queijo com bacon', 'Quiche de escarola com queijo', 'Quiche de queijo branco com peito de peru', 'Quiche de abobrinha com queijo', 'Quiche de shitake com queijo', 'Quiche de palmito com queijo', 'Lasanha à bolonhesa'] },
  { cat: 'Panquecas', items: ['Panqueca de carne', 'Panqueca de palmito', 'Panqueca de ricota com espinafre', 'Panqueca de frango com catupiry'] },
  { cat: 'Sopas', items: ['Sopa de legumes', 'Sopa de legumes com carne', 'Sopa de abóbora com carne', 'Sopa de abóbora com gengibre', 'Sopa de alho poró', 'Sopa de feijão carioca (bacon à parte)', 'Sopa de ervilha com frango desfiado', 'Canja de galinha com cenoura'] },
]
/** Foto de cada categoria (fotos da Chef quando houver) */
export const FROZEN_PHOTOS: Record<string, string> = {
  'Carnes bovinas': P_CARNES, Peixes: P_PEIXES, Aves: P_AVES, Suínos: P_SUINOS,
  Massas: P_MASSAS, Panquecas: P_PANQ, Sopas: P_SOPAS,
}
/** Cada 2 sopas equivalem a 1 prato */
export const dishWeight = (name: string) => (FROZEN_MENU.find((c) => c.cat === 'Sopas')!.items.includes(name) ? 0.5 : 1)

// Eventos: opções de cardápio pedidas pelo Ryan
export const EVENT_MENUS = ['Café da manhã', 'Brunch', 'Coffee break', 'Almoço', 'Jantar', 'Coquetel', 'Happy hour', 'Aniversário', 'Casamento', 'Churrasco', 'Feijoada']
export const EVENT_TYPES = EVENT_MENUS
export const EVENT_EXTRAS = [
  { id: 'loucas', name: 'Louças', desc: 'Pratos, talheres, taças e copos para todos os convidados.' },
  { id: 'bar', name: 'Bar', desc: 'Bar montado com bartender.' },
]

// Cardápio de eventos (PDF "Cardápio Eventos"), usado nos orçamentos e cardápios
export const EVENT_CATALOG: { cat: string; max: number; items: string[] }[] = [
  { cat: 'Canapés frios', max: 3, items: ['Carpaccio bovino ao molho de alcaparras', 'Ceviche de salmão, Saint Peter e ervas', 'Mini espeto de búfala, tomate-cereja e manjericão', 'Mix de amendoins, castanhas e frutas secas', 'Brigadeiro de ricota com figo, bacon e crocante de nozes', 'Brigadeiro de damasco, ervas e crocante de parma', 'Rolê de aspargos, philadelphia e parma', 'Guacamole', 'Burrata ao pesto e tomate-cereja confitado com ervas'] },
  { cat: 'Canapés quentes', max: 2, items: ['Canapé de cebola, maionese e cereja', 'Beiju de tapioca gratinado com parmesão', 'Canapé de banana com gorgonzola', 'Queijo coalho com melado de cana', 'Mini vol-au-vent de palmito com champignon', 'Mini vol-au-vent de shitake com queijo', 'Mini espeto de berinjela, abobrinha e peperoni', 'Tâmaras assadas com bacon', 'Bruschetta italiana', 'Mini batata com cheddar e bacon', 'Arancini de damasco, queijo e parma', 'Beiju de tapioca, requeijão, banana e mel trufado', 'Beiju de tapioca com parmesão e alecrim', 'Mini pastéis variados', 'Dadinho de tapioca com geleia de pimenta'] },
  { cat: 'Pratos frios', max: 2, items: ['Salada de grão-de-bico com lascas de bacalhau e azeitonas', 'Salada cremosa Waldorf de batatas e frutas', 'Tabule de quinoa com frutas secas e castanhas', 'Tabule de quinoa com legumes', 'Salada de berinjela italiana', 'Cuscuz de camarão', 'Cuscuz de palmito', 'Salada de folhas variadas, tomate-cereja, manga e parmesão em lascas', 'Salada de folhas variadas, tomate-cereja e búfala', 'Salada de frutos do mar com arroz sete grãos e ervas'] },
  { cat: 'Pratos quentes', max: 2, items: ['Peito de peru recheado com damasco', 'Rocambole de frango com queijo, alho poró e ervas', 'Tender recheado com queijo brie', 'Frango ao curry com maçã verde', 'Pernil suíno assado', 'Lombo suíno com ou sem recheio de figo ou ameixa', 'Pernil de cordeiro ao molho de vinho do porto com farofa de nozes', 'Salmão com ervas em crosta de massa folhada', 'Cherne sobre cama de banana-da-terra ao molho de passas e ervas', 'Salmão ao molho de alho poró', 'Salmão ao molho de maracujá', 'Bobó de camarão', 'Vatapá', 'Moqueca de robalo ou namorado', 'Mini acarajé', 'Picadinho de filé com legumes (tipo bourguignon)', 'Rosbife ao molho de passas e bacon', 'Iscas de filé ao molho de shitake e vinho', 'Picadinho à brasileira', 'Bife Wellington', 'Filé ao molho poivre', 'Camarão ao curry', 'Camarão provençal', 'Arroz de pato com chips de linguiça portuguesa', 'Churrasco em geral', 'Feijoada light', 'Filé de truta ao molho de ervas', 'Brandade de bacalhau com batata-doce', 'Bacalhau à lagareiro', 'Bacalhau com natas', 'Bacalhau à Gomes de Sá', 'Polenta italiana com ragu de ossobuco ou costela bovina', 'Carré de cordeiro ao molho de ervas', 'Paella valenciana', 'Paella de frutos do mar'] },
  { cat: 'Quiches', max: 1, items: ['Tomate seco, rúcula e búfala', 'Peru e queijo branco', 'Queijo e bacon', 'Queijo e escarola', 'Abobrinha e gorgonzola', 'Alho poró e queijo', 'Berinjela e queijo', 'Palmito e queijo'] },
  { cat: 'Acompanhamentos', max: 3, items: ['Purê de maçã', 'Arroz branco com amêndoas', 'Arroz com passas', 'Arroz com champanhe ou vinho branco', 'Arroz selvagem', 'Arroz integral', 'Arroz sete grãos', 'Mini batatas com alecrim', 'Mini cebolas caramelizadas', 'Farofa rica', 'Farofa de banana-da-terra', 'Farofa de ameixa e damasco', 'Farofa de bacon com abacaxi', 'Farofa de dendê', 'Cuscuz marroquino com amêndoas em lâminas', 'Aligot (purê de batata e dois queijos elásticos)', 'Aspargos ao azeite e alho'] },
  { cat: 'Sobremesas', max: 2, items: ['Tiramisu', 'Manjar branco com ameixa', 'Sorvete de creme crocante com calda de frutas vermelhas ou chocolate', 'Poire Belle Hélène (peras em calda de vinho, sorvete de creme e calda de chocolate)', 'Torta de maçã com sorvete de creme', 'Mousse de chocolate com amêndoas', 'Torta mil-folhas com creme inglês e frutas frescas', 'Bolo de abacaxi com coco fresco', 'Suflê Romeu e Julieta com calda de catupiry', 'Mousse de maracujá', 'Mousse de limão', 'Torta de limão', 'Brownie de chocolate com nozes', 'Cocada rústica de forno', 'Doce de goiaba em compota', 'Brigadeiro de colher com flor de sal', 'Palha italiana', 'Banoffee', 'Quindão', 'Panna cotta com calda de frutas vermelhas', 'Mini doces variados', 'Charlote de abacaxi'] },
]
export const ALWAYS_DESSERT = 'Frutas da estação'

/** Categorias criadas pela Chef (vêm de db.library.cats; atualizado pelo store) */
let EXTRA_CATS: { cat: string; max: number }[] = []
export const setExtraCats = (c?: { cat: string; max: number }[]) => { EXTRA_CATS = c ?? [] }
export const allCats = () => [...EVENT_CATALOG.map((c) => ({ cat: c.cat, max: c.max })), ...EXTRA_CATS.filter((c) => !EVENT_CATALOG.some((e) => e.cat === c.cat))]
