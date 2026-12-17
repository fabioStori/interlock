// The themed campaigns: which paintings hang in each, and what is told along the way.
export interface Themed { tags?: readonly string[] }
export interface Collection {
  id: string; name: string;
  /** How collections are grouped on the card. */
  kind: 'All' | 'Artist' | 'Style' | 'Subject' | 'Colour';
  text: string;
  /** Told one by one: after the first boss, the second, and the last. */
  notes: readonly [string, string, string] | null;
  /** The tag its paintings carry; null for all of them. */
  tag: string | null;
}
export const COLLECTIONS: Collection[] = [
  { id: 'all', name: 'The whole gallery', kind: 'All', tag: null, text: 'Any painting can come up', notes: null },
  { id: 'vangogh', name: 'Vincent van Gogh', kind: 'Artist', tag: 'vangogh', text: 'Ten years of work, from dark kitchens to burning fields', notes: [
    'Van Gogh only decided to become an artist at 27. Everything he made, over two thousand works, comes from the ten years that followed.',
    'His brother Theo, an art dealer in Paris, sent him money and paint for years. Most of what we know about the paintings comes from the letters Vincent wrote to him.',
    'Vincent died in 1890 and Theo six months later. Theo’s widow, Jo van Gogh-Bonger, spent the rest of her life showing the paintings and publishing the letters. Without Jo, few people would know them.',
  ] },
  { id: 'monet', name: 'Claude Monet', kind: 'Artist', tag: 'monet', text: 'Stacks of wheat, lily ponds and light on the water', notes: [
    'One of Monet’s paintings, Impression, Sunrise, gave the Impressionists their name: in 1874 a critic used its title to mock the whole group.',
    'In 1883 he settled at Giverny, west of Paris. He spent the rest of his life shaping its garden and its water-lily pond, and painting them.',
    'In his last years, with failing eyes, he painted huge water-lily panels and gave them to France. They hang in two oval rooms at the Musée de l’Orangerie in Paris.',
  ] },
  { id: 'cezanne', name: 'Paul Cézanne', kind: 'Artist', tag: 'cezanne', text: 'Apples, Provence and the shape of things', notes: [
    'Cézanne grew up in Aix-en-Provence. At school there, his closest friend was the future writer Émile Zola.',
    'The Paris Salon turned him down year after year. His first solo show came only in 1895, put on by the dealer Ambroise Vollard, when Cézanne was 56.',
    'After his death in 1906, young painters such as Picasso and Braque studied his work closely. His tilted tables and blocks of colour led the way to Cubism.',
  ] },
  { id: 'degas', name: 'Edgar Degas', kind: 'Artist', tag: 'degas', text: 'Dancers, milliners and the Paris stage', notes: [
    'Degas showed his work at seven of the eight Impressionist exhibitions, yet he never liked the name Impressionist.',
    'His wax sculpture Little Dancer Aged Fourteen was shown in 1881 wearing a real tutu and a silk ribbon. Many visitors were shocked.',
    'As his eyesight failed in later life, he turned more and more to pastel and to sculpture.',
  ] },
  { id: 'hokusai', name: 'Katsushika Hokusai', kind: 'Artist', tag: 'hokusai', text: 'Fuji, the great wave and travellers in the wind', notes: [
    'Hokusai worked under more than thirty names in his long career, and is said to have moved house over ninety times.',
    'He was in his seventies when he made Thirty-Six Views of Mount Fuji. Despite the title, the series grew to forty-six prints.',
    'Near the end he wrote that if he lived to 110, every dot and line he drew would be alive. He died in 1849, at 88.',
  ] },
  { id: 'japan', name: 'Japanese prints', kind: 'Style', tag: 'japan', text: 'Hokusai and Hiroshige on the road, with Fuji in view', notes: [
    'These are prints, so there was never just one. A designer drew the picture, a carver cut it into blocks of wood, a printer pressed the colours one after another, and a publisher paid for it all.',
    'They are called ukiyo-e, pictures of the floating world: theatre, travel, fashion, famous views. They were cheap, and nobody expected them to last.',
    'In the 1850s they reached Europe, some of them, it is said, as wrapping paper. Monet collected them, Van Gogh copied them, and the empty spaces and cut-off edges of modern painting owe them a great deal.',
  ] },
  { id: 'modern', name: 'Impressionism and after', kind: 'Style', tag: 'modern', text: 'France, 1864 to 1907: light, boulevards and strong colour', notes: [
    'Paint in metal tubes, sold from the 1840s, made it easy to carry a studio outdoors. Renoir is said to have remarked that without tubes there would have been no Impressionism.',
    'In 1874 about thirty artists took over a photographer’s studio in Paris and showed their work without asking the official Salon. A critic took a title by Monet, Impression, Sunrise, and made fun of it. The name stayed.',
    'The next ones each took a different road. Seurat built pictures out of dots, Cézanne out of planes, Gauguin and Van Gogh out of pure colour. Twenty years later that became modern art.',
  ] },
  { id: 'masters', name: 'Old Masters', kind: 'Style', tag: 'masters', text: 'Three centuries of Europe, from Memling to Guardi', notes: [
    'Colours came from earth, plants, insects and stones. The finest blue, ultramarine, was ground from lapis lazuli brought from Afghanistan, and could cost more than gold.',
    'Painters trained as apprentices. They ground colours and prepared canvases for years before they were trusted with a background, and later a face.',
    'Painters in Venice and the Low Countries made oil paint and canvas popular. Canvas was light and could be rolled up, so pictures could be sold far from where they were made.',
  ] },
  { id: 'america', name: 'America', kind: 'Style', tag: 'america', text: 'Wild country, heavy seas and life in between', notes: [
    'Cole, Church, Kensett and Bierstadt are called the Hudson River School, after the valley where the first of them painted. It was a nickname, and not a kind one.',
    'Winslow Homer began as a magazine illustrator and drew the Civil War at the front. As a painter in oil and watercolour, Homer taught himself nearly everything.',
    'Many American painters learned abroad: Leutze in Düsseldorf, Eakins and Sargent in Paris, Chase in Munich. They came back with new methods and turned them on what was in front of them.',
  ] },
  { id: 'water', name: 'Waters', kind: 'Subject', tag: 'water', text: 'Seas, rivers, lakes and the boats on them', notes: [
    'Water has no colour of its own to paint. It takes the sky, the shore and the bottom, so painting it means painting everything else.',
    'Waves never hold still. Homer watched them for years from a house on the rocks of Maine; Hokusai drew them again and again for some thirty years before the Great Wave.',
    'The sea was dangerous and dull to most people until about 1800. Then came sea bathing, railways to the coast, and painters following the crowds.',
  ] },
  { id: 'people', name: 'People', kind: 'Subject', tag: 'people', text: 'Faces, families, dancers and players', notes: [
    'For centuries, pictures of ordinary people were ranked below history and religion. Bruegel, La Tour, Vermeer and Degas are some of those who painted them anyway.',
    'A sitter might pose for weeks. Cézanne’s dealer sat for him 115 times, and was told afterwards that the shirt front was not bad.',
    'Look at where people look. Painters use the direction of the eyes to lead you through a picture, often straight to the thing they most want you to see.',
  ] },
  { id: 'blue', name: 'Blue', kind: 'Colour', tag: 'blue', text: 'The bluest paintings in the gallery', notes: [
    'For most of history a good blue was rare. Ultramarine was made from a stone from Afghanistan and was kept for the most important parts of a picture.',
    'Prussian blue was found by accident in Berlin in the early 1700s, by a colour maker who wanted red. It is the blue of the Great Wave.',
    'In 1824 a French society offered a prize for a cheap ultramarine made in a workshop. It was won in 1828, and from then on every painter could afford blue skies.',
  ] },
  { id: 'gold', name: 'Gold', kind: 'Colour', tag: 'gold', text: 'Ochre, wheat and lamplight', notes: [
    'Ochre, a yellow earth, is one of the oldest paints there is. It was already used in caves tens of thousands of years ago.',
    'Chrome yellow, new in the 1800s, gave Van Gogh his sunflowers. It slowly turns brown in light, and some of his yellows were once brighter than they are now.',
    'Old varnish turns yellow too. When a picture is cleaned, a golden evening sometimes turns out to have been a blue afternoon.',
  ] },
  { id: 'green', name: 'Green', kind: 'Colour', tag: 'green', text: 'Gardens, olive groves and the sea', notes: [
    'Green is hard to make. Old painters often laid yellow over blue; where the yellow has faded, their leaves have turned blue.',
    'Emerald green, a favourite of the 1800s, was made with arsenic. It was also used for wallpaper, with terrible results.',
    'Van Gogh wrote that olive trees kept changing: now more blue, now greener, now silver. He tried to catch them at least fifteen times.',
  ] },
  { id: 'red', name: 'Red', kind: 'Colour', tag: 'red', text: 'Red earth, red cloth, red mountains', notes: [
    'Vermilion, made from mercury, was the brightest red for two thousand years.',
    'Carmine comes from small insects that live on cactus. After silver, it was one of the most valuable things shipped from Mexico to Europe.',
    'Some reds do not last. The pink behind Van Gogh’s irises has faded almost to white.',
  ] },
];
/** The last campaign: an act from each of three collections won. Not a room of the gallery. */
export const EXHIBITION: Collection = { id: 'exhibition', name: 'The Exhibition', kind: 'All', tag: null, text: 'Three collections you have won, one for each act, each played its own way', notes: null };
/** Campaigns won in this many collections open the Exhibition; the whole gallery is not one. */
export const EXHIBITION_OPENS = 5;
export const collection = (id: string | null | undefined): Collection => (id === EXHIBITION.id ? EXHIBITION : COLLECTIONS.find((c) => c.id === id) ?? COLLECTIONS[0]!);
/** The collections won that count toward the Exhibition. */
export const themedWon = (won: readonly string[]): string[] => won.filter((id) => !!COLLECTIONS.find((c) => c.id === id)?.tag);
export const exhibitionOpen = (won: readonly string[]): boolean => themedWon(won).length >= EXHIBITION_OPENS;
/** The paintings of a collection, by their place in the gallery. */
export function paintingsIn(id: string | null | undefined, art: readonly Themed[]): number[] {
  const { tag } = collection(id);
  return art.flatMap((a, i) => (tag === null || a.tags?.includes(tag) ? [i] : []));
}
