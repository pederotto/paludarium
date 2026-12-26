// The frog's limb and trunk muscles (docs/MUSCLES.md), the template every anuran shares: named landmarks on the 17-bone skeleton
// (tools/rig/skeleton.mjs frogBones), and the muscles, or functional groups of them, as paths between those landmarks with their mass
// share, fibres and tendon. A species overrides numbers, never the list. Every number says where it comes from (`src`) and how sure
// it is (`tag`: measured on the species or a homologous muscle, scaled from another species or by a stated rule, or a guess).
//
// Anatomy: Collings & Richards 2019, PeerJ 7:e7003, Table 2 (origins and insertions of 41 muscles, Phlyctimantis maculatus); the
// functional groups of Leavey, Richards & Porro 2024, J Anat 245:751, Table 1; the hip actions of Collings et al. 2022, Front Bioeng
// 10:806174, Table 6 (moment arms of a MuJoCo model of the same frog). Ids are the papers' abbreviations; a group lists its members.
//
// The forelimb and the flank (26 Dec 2026): attachments Ecker 1889, The Anatomy of the Frog (transl. Haslam), Section II, by paragraph, and
// Manzano, Abdala & Herrel 2008, J Anat 213:296 (the forearm of tree frogs); when they fire: the same paper's EMG of walking tree frogs
// (Phyllomedusa bicolor, the red-eye's subfamily, and Litoria caerulea) and, landing, the cane toad's (Gillis et al. 2010; Cox et al. 2018).
//
// Landmarks: on a bone of the skeleton, `t` along it (bone lengths from its head; < 0 or > 1 past its ends), then across it in that
// bone's flesh radii (the skeleton's `r`): `post` toward the flexor side (the side the next bone folds onto: the back of the thigh,
// the calf, the sole), `dors` toward the frog's back, `out` away from the midline (pelvis only). A pelvis landmark is placed from the
// hip of its side (`at: 'hip'`, the acetabulum) or from the pelvis' axis (`at: 'axis'`, the midline: urostyle). The skeleton's hip
// sits where the thigh leaves the body, lateral of the real acetabulum, so the pelvic landmarks are set from it with the real
// offsets (behind, above, below it) and the lines of pull about the joint the skin turns about stay true (docs/MUSCLES.md).
import { framePoint, pathLength, wrapLength, across, vec } from '../util/musculo.js';
import { HOP } from '../util/gait.js';

export const MUSCLES_SCHEMA = 1;
const HIPR_AT = [10, 45, 90, 135];       // (the femur's whole tested range, Collings 2022: a retractor throughout)          // bump when a field's meaning changes (the bake and the runtime check it)

const { sub, add, mul, cross, norm, dot, len } = vec;

// --- Landmarks ---------------------------------------------------------------------------------------------------------------------
// soft: a soft-tissue anchor (an aponeurosis, a tendon's bend over a joint), not on the bone itself; it must still lie inside the skin.
export const ANURAN_LANDMARKS = {
  // pelvis (bone 'pelvis', vent to sacrum): `t` in pelvis lengths, across in the pelvis' flesh radius
  urostyle_post:   { bone: 'pelvis', at: 'axis', t: 0.10, dors: 0.70, what: 'posterior urostyle, dorsal midline over the vent' },
  urostyle_ant:    { bone: 'pelvis', at: 'axis', t: 0.80, dors: 0.75, what: 'anterior half of the urostyle' },
  sacrum:          { bone: 'pelvis', at: 'hip', t: 0.95, dors: 0.35, out: -0.15, what: 'sacral diapophysis, dorsal' },
  ilium_ant:       { bone: 'pelvis', at: 'hip', t: 0.80, dors: 0.15, out: -0.10, what: 'anterior iliac shaft by the sacroiliac joint' },
  ilium_lat:       { bone: 'pelvis', at: 'hip', t: 0.45, dors: 0.05, out: 0.05, what: 'lateral iliac shaft' },
  ilium_med:       { bone: 'pelvis', at: 'hip', t: 0.45, dors: -0.05, out: -0.30, what: 'medial iliac shaft' },
  ilium_dors:      { bone: 'pelvis', at: 'hip', t: 0.10, dors: 0.40, out: -0.05, what: 'dorsal rim of the ilium above the acetabulum' },
  ilium_vent:      { bone: 'pelvis', at: 'hip', t: 0.18, dors: -0.30, out: -0.05, what: 'ventral ilium in front of the acetabulum' },
  ilium_vent_acet: { bone: 'pelvis', at: 'hip', t: 0.06, dors: -0.35, out: -0.05, what: 'ventral border of the ilium at the acetabulum' },
  // (the pelvic disc is thin from side to side, so its rims sit almost straight behind, above and below the acetabulum)
  ischium_dors:    { bone: 'pelvis', at: 'hip', t: -0.12, dors: 0.30, out: -0.08, what: 'dorsal rim of the ischium' },
  ischium_post:    { bone: 'pelvis', at: 'hip', t: -0.16, dors: 0.00, out: -0.08, what: 'posterior ischium' },
  ischium_vent:    { bone: 'pelvis', at: 'hip', t: -0.10, dors: -0.35, out: -0.08, what: 'ventral border of the ischium, behind the acetabulum' },
  pubis:           { bone: 'pelvis', at: 'hip', t: 0.10, dors: -0.45, out: -0.08, what: 'ventral rim of the disc in front of the ischium (pubis): placed so the straps\' line of pull protracts, as Collings 2022 finds' },
  // the trunk (`trunk: true`: a bone without a side; `out` is toward the muscle's own side, in the bone's flesh radii). Placed on the plate
  // of the edible frog's muscular system (Hogya, refs/frog-muscles-1006): the longissimus dorsi a strap beside the midline of the back, from
  // the sacral region over the vertebral column to the back of the skull. The exact spots are guesses (tag guess).
  lgd_sacrum:      { trunk: true, bone: 'pelvis', t: 0.80, dors: 0.55, out: 0.45, what: 'dorsal ilium beside the urostyle and sacrum: where the longissimus starts' },
  lgd_spine:       { trunk: true, bone: 'spine', t: 0.50, dors: 0.55, out: 0.45, what: 'beside the vertebral column, mid trunk' },
  lgd_spineB:      { trunk: true, optional: true, bone: 'spineB', t: 0.50, dors: 0.55, out: 0.45, what: 'beside the vertebral column, the front half of a body with the trunk in two bones' },
  lgd_occ:         { trunk: true, bone: 'head', t: 0.10, dors: 0.50, out: 0.40, what: 'back of the skull, beside the occiput' },
  // the flank wall (the external oblique, a sheet: `sheet` below). Ecker par. 29: from the aponeurosis over the long back muscles, with a slip from the
  // back edge of the scapula running down and back, to the linea alba round the rectus; Holmes 1906 p. 255 has its fibres run "obliquely upward and
  // forward": both a line from high in front, over the widest part of the flank, to low behind. (`front`: the front trunk bone, spineB or the one spine; `t1` its place on the one)
  obe_dors:        { trunk: true, bone: 'front', t: 0.60, t1: 0.80, dors: 0.45, out: 0.75, soft: true, what: 'dorsal fascia beside the long back muscles, behind the scapula' },
  obe_flank:       { trunk: true, bone: 'spine', t: 0.40, t1: 0.25, dors: -0.05, out: 0.95, soft: true, what: 'the widest part of the flank' },
  obe_vent:        { trunk: true, bone: 'pelvis', t: 0.62, dors: -0.60, out: 0.62, soft: true, what: 'the aponeurosis to the linea alba, beside the rectus, low on the hind flank' },
  // the shoulder girdle: from the shoulder joint, `t` toward the head and `dors`, `out` in lengths of the upper arm (carried by the scapula when the skeleton has one)
  clavicle:        { bone: 'girdle', t: 0.45, dors: -0.20, out: -0.50, what: 'clavicle, precoracoid and omosternum, in front of the shoulder (Ecker par. 55)' },
  shoulder_ant:    { bone: 'girdle', t: 0.12, dors: -0.10, out: 0.00, soft: true, what: 'over the front of the shoulder joint: the deltoid and the biceps\' tendon pass round the head of the humerus' },
  scap_post:       { bone: 'girdle', t: -0.12, dors: 0.12, out: -0.05, what: 'posterior border of the scapula at the glenoid (Ecker par. 56, the long head of the triceps)' },
  // the chest: at the shoulder's level on the trunk's axis, `t` toward the head in upper-arm lengths, `dors` and `out` in the trunk's flesh radii
  sternum:         { bone: 'chest', t: -0.55, dors: -0.70, out: 0.25, what: 'sternum, xiphisternum and the fascia of the rectus (Ecker par. 52: the sternal and abdominal parts as one line)' },
  epicoracoid:     { bone: 'chest', t: 0.15, dors: -0.60, out: 0.15, what: 'episternum, omosternum and epicoracoid (Ecker par. 54)' },
  dors_fascia:     { bone: 'chest', t: -0.95, dors: 0.60, out: 0.45, what: 'fascia dorsalis, behind the suprascapula (Ecker par. 32, 51)' },
  // humerus (bone 'arm'): `post` the flexor side of the elbow, where the crista deltoidea stands
  delt_crest:      { bone: 'arm', t: 0.50, post: 0.45, what: 'crista deltoidea, down the shaft (the deltoid reaches near the elbow)' },
  pect_crest:      { bone: 'arm', t: 0.32, post: 0.40, what: 'groove beside the crista deltoidea' },
  lat_crest:       { bone: 'arm', t: 0.28, post: 0.15, what: 'outer face of the crista deltoidea (the common tendon of latissimus and infraspinatus)' },
  tri_shaft:       { bone: 'arm', t: 0.50, post: -0.50, what: 'behind the humerus (the inner and outer heads arise along it)' },
  crad_groove:     { bone: 'arm', t: 0.50, post: 0.40, what: 'the groove along the crista deltoidea the sternoradialis tendon runs in' },
  epicondyle_med:  { bone: 'arm', t: 0.95, post: 0.15, what: 'epicondylus medialis: the common flexor origin' },
  epicondyle_lat:  { bone: 'arm', t: 0.95, post: -0.05, what: 'epicondylus lateralis: the common extensor origin' },
  // radio-ulna (bone 'forearm'): `post` the side that faces the upper arm, `palm` the palm's side
  olecranon:       { bone: 'forearm', t: 0.05, post: -0.45, what: 'proximal radio-ulna, over the back of the elbow' },
  radius_prox:     { bone: 'forearm', t: 0.12, post: 0.35, what: 'proximal radius' },
  forearm_flex:    { bone: 'forearm', t: 0.40, palm: 0.50, what: 'the middle of the forearm, palm side' },
  forearm_ext:     { bone: 'forearm', t: 0.40, palm: -0.50, what: 'the middle of the forearm, back of the hand side' },
  wrist_flex:      { bone: 'forearm', t: 0.94, palm: 0.40, what: 'the wrist, palm side' },
  wrist_ext:       { bone: 'forearm', t: 0.94, palm: -0.40, what: 'the wrist, back of the hand side' },
  palm_apo:        { bone: 'hand', t: 0.25, palm: 0.40, soft: true, what: 'aponeurosis palmaris and the finger tendons' },
  hand_dors:       { bone: 'hand', t: 0.25, palm: -0.40, soft: true, what: 'the aponeurosis on the back of the hand' },
  // femur (bone 'thigh')
  femur_prox:      { bone: 'thigh', t: 0.12, post: 0.15, what: 'proximal femur' },
  troch_post:      { bone: 'thigh', t: 0.03, post: 0.45, dors: 0.05, soft: true, what: 'behind the femoral head: the short retractors pass round it' },
  femur_prox_ant:  { bone: 'thigh', t: 0.10, post: -0.35, dors: 0.15, what: 'proximal femur, anterior: the line of the iliac muscles over the hip' },
  femur_prox2:     { bone: 'thigh', t: 0.28, post: 0.20, dors: -0.05, what: 'proximal femur below the head (quadratus femoris, gemellus, obturator externus spread to here)' },
  femur_mid:       { bone: 'thigh', t: 0.50, post: 0.20, dors: -0.15, what: 'mid femoral shaft, posteroventral' },
  femur_dist:      { bone: 'thigh', t: 0.80, post: 0.20, dors: -0.20, what: 'distal third of the femoral shaft' },
  knee_ant:        { bone: 'thigh', t: 0.92, post: -0.60, dors: 0.10, soft: true, what: 'anterior knee aponeurosis, above the knee (it wraps over the knee: wraps.knee)' },
  knee_post:       { bone: 'thigh', t: 0.97, post: 0.35, dors: -0.05, soft: true, what: 'posterior knee aponeurosis' },
  knee_med:        { bone: 'thigh', t: 0.96, post: 0.35, dors: -0.55, soft: true, what: 'medial (ventral) knee aponeurosis' },
  knee_lat:        { bone: 'thigh', t: 0.98, post: 0.10, dors: 0.55, soft: true, what: 'lateral (dorsal) knee aponeurosis' },
  // tibiofibula (bone 'shin'): `post` is the calf side
  tib_prox_ant:    { bone: 'shin', t: 0.10, post: -0.50, what: 'proximal tibiofibula, anterior crest' },
  tib_prox_post:   { bone: 'shin', t: 0.10, post: 0.30, what: 'proximal tibiofibula, posterior' },
  tib_prox_vent:   { bone: 'shin', t: 0.12, post: 0.20, dors: -0.30, what: 'proximal tibiofibula, ventral' },
  tib_prox_lat:    { bone: 'shin', t: 0.08, post: 0.05, dors: 0.35, what: 'proximal tibiofibula, lateral (fibular) side' },
  tib_mid_ant:     { bone: 'shin', t: 0.40, post: -0.30, what: 'anterior tibiofibula' },
  tib_mid_post:    { bone: 'shin', t: 0.40, post: 0.30, what: 'posterior tibiofibula, mid-shaft (the tibialis posticus arises along 0.33-1.0, CR19 Table 2)' },
  tib_dist_lat:    { bone: 'shin', t: 0.85, post: -0.05, dors: 0.30, what: 'distal tibiofibula, lateral' },
  tib_dist_antmed: { bone: 'shin', t: 0.65, post: -0.30, dors: -0.20, what: 'distal tibiofibula, anteromedial' },
  calf:            { bone: 'shin', t: 0.50, post: 0.50, what: 'the calf, along the back of the tibiofibula' },
  heel_post:       { bone: 'shin', t: 0.92, post: 0.45, soft: true, what: 'above the back of the heel (the plantaris tendon wraps over the heel: wraps.heel)' },
  // astragalus and calcaneum (bone 'foot', the long tarsus): `post` is the sole
  tars_prox_plant: { bone: 'foot', t: 0.06, post: 0.45, what: 'proximal astragalus and calcaneum, plantar' },
  tars_prox_ant:   { bone: 'foot', t: 0.10, post: -0.45, what: 'proximal astragalus, medial and dorsal' },
  tars_prox_side:  { bone: 'foot', t: 0.06, post: 0.20, dors: 0.30, what: 'proximal calcaneum, lateral border' },
  // the foot (bone 'toes')
  plantar_apo:     { bone: 'toes', t: 0.15, post: 0.45, soft: true, what: 'plantar aponeurosis' },
};

// --- Muscles -----------------------------------------------------------------------------------------------------------------------
// id        a muscle or functional group, members: the papers' abbreviations (CONTRACTS.md)
// path      landmarks from origin through via-points to insertion
// belly     the fleshy part, as fractions of the path's rest length (the rest is tendon or aponeurosis)
// seg       the segment whose muscle mass it shares: 'thigh' or 'shank'; share: its fraction of that segment's muscle mass
// fibre     lf: optimal fibre length over the belly's length; alpha: pennation at optimal length (deg); ln0: fibre length over optimal
//           in the sitting frog's crouch (extensors are stretched there, ready to push: Lutz & Rome 1994 for Rana's semimembranosus)
// e0        tendon strain at the muscle's maximum force
// hipAt     femur protractions (deg, protractionAt) its hip action holds at, from its source (Collings 2022: 45-135); default [90]
// acts      its action on each joint it crosses, as its source names it: hip protractor (flexor) / retractor (extensor), knee and
//           ankle flexor / extensor; 'variable' when the source finds it changes with posture (no sign asserted)
// drive     when it fires: 'push' with the hop's take-off and the kick's thrust, 'recover' as the legs fold back (excitation below)
// visible   a superficial belly that shapes the skin (render/creatures/muscles.js draws these); deep ones only work
const G = (note) => ({ src: 'none yet', tag: 'guess', note });
export const ANURAN_MUSCLES = [
  // thigh
  { id: 'TRI', drive: 'push', members: ['CR', 'GL', 'TFL'], name: 'triceps femoris: cruralis, gluteus magnus, tensor fasciae latae',
    path: ['ilium_vent', 'femur_prox_ant', 'knee_ant', 'tib_prox_ant'], wraps: { knee: 'ant' }, belly: [0.06, 0.8], seg: 'thigh', share: 0.28,
    fibre: { lf: 0.35, alpha: 20, ln0: 1.1 }, e0: 0.04, hipAt: [45, 90, 135], acts: { hip: 'protractor', knee: 'extensor' },
    actSrc: 'hip: Collings 2022 Table 6 (CR/GL one MTU); knee: Leavey 2024 Table 1', visible: true,
    num: G('cruralis the largest, most pinnate thigh muscle (Leavey 2024); share, fibres and tendon wait for R1') },
  { id: 'SM', drive: 'push', members: ['SM'], name: 'semimembranosus',
    path: ['ischium_dors', 'knee_lat', 'tib_prox_lat'], belly: [0.05, 0.9], seg: 'thigh', share: 0.15,
    fibre: { lf: 0.75, alpha: 0, ln0: 1.15 }, e0: 0.04, hipAt: [45, 90, 135], acts: { hip: 'retractor', knee: 'variable' },
    // (into the knee aponeurosis laterally and ventrally, Collings & Richards 2019 Table 2; until 5 Oct 15:1x it ran behind the knee,
    // a pure flexor by its path while its action is posture-dependent: anatomy specialist A1, control/anatomy-A1.md item 2)
    actSrc: 'hip: Collings 2022 Table 6; knee changes with posture (Kargo & Rome 2002)', visible: true,
    num: G('internal oblique septum (Collings 2019 Fig 9): may act as two parts') },
  { id: 'GR', drive: 'push', members: ['GRma', 'GRmi'], name: 'gracilis major and minor',
    path: ['ischium_post', 'knee_med', 'tib_prox_vent'], belly: [0.04, 0.9], seg: 'thigh', share: 0.15,
    fibre: { lf: 0.7, alpha: 0, ln0: 1.1 }, e0: 0.04, hipAt: [45, 90, 135], acts: { hip: 'retractor', knee: 'variable' },
    actSrc: 'hip: Collings 2022 Table 6', visible: true, num: G('major has a U-shaped tendinous septum') },
  { id: 'IFB', drive: 'push', members: ['IFB'], name: 'iliofibularis',
    path: ['ilium_dors', 'knee_lat', 'tib_prox_lat'], belly: [0.05, 0.9], seg: 'thigh', share: 0.03,
    fibre: { lf: 0.85, alpha: 0, ln0: 1.0 }, e0: 0.04, acts: { hip: 'variable', knee: 'variable' },
    actSrc: 'hip: Collings 2022 Table 6 (protractor in swing, retractor in stance)', visible: true, num: G('') },
  { id: 'ST', drive: 'recover', members: ['ST'], name: 'semitendinosus (two heads, one tendon)',
    path: ['ischium_post', 'femur_dist', 'tib_prox_vent'], belly: [0.05, 0.7], seg: 'thigh', share: 0.05,
    fibre: { lf: 0.8, alpha: 0, ln0: 0.95 }, e0: 0.04, acts: { knee: 'flexor' },
    actSrc: 'knee: Leavey 2024 Table 1', visible: true, num: G('ventral head passes through the adductor magnus') },
  { id: 'SA_AL', drive: 'recover', members: ['SA', 'AL'], name: 'sartorius and adductor longus',
    path: ['pubis', 'femur_mid', 'knee_med', 'tib_prox_vent'], belly: [0.04, 0.85], seg: 'thigh', share: 0.05,
    fibre: { lf: 0.9, alpha: 0, ln0: 0.95 }, e0: 0.04, hipAt: [45, 90, 135], acts: { hip: 'protractor' },
    actSrc: 'hip: Collings 2022 Table 6 (both)', visible: true, num: G('') },
  { id: 'AM', drive: 'push', members: ['AM'], name: 'adductor magnus (dorsal and ventral heads)',
    path: ['ischium_vent', 'femur_dist'], belly: [0.05, 0.95], seg: 'thigh', share: 0.11,
    fibre: { lf: 0.6, alpha: 10, ln0: 1.05 }, e0: 0.04, hipAt: [45, 90, 135], acts: { hip: 'retractor' },
    actSrc: 'hip: Collings 2022 Table 6 (Leavey 2024 Table 1 groups it with the protractors: posture)', visible: true, num: G('') },
  { id: 'ILI', drive: 'recover', members: ['II', 'IE'], name: 'iliacus internus and externus',
    path: ['ilium_med', 'ilium_vent', 'femur_prox'], belly: [0.05, 0.85], seg: 'thigh', share: 0.06,
    fibre: { lf: 0.6, alpha: 10, ln0: 0.9 }, e0: 0.04, hipAt: [45, 90, 135], acts: { hip: 'protractor' },
    actSrc: 'hip: Collings 2022 Table 6 (II, IE)', visible: false, num: G('II wraps ventrally round the ilium') },
  { id: 'HIPR', drive: 'push', members: ['PY', 'QF', 'GE'], name: 'short hip retractors: pyriformis, quadratus femoris, gemellus',
    path: ['urostyle_post', 'troch_post', 'femur_prox2'], belly: [0.05, 0.9], seg: 'thigh', share: 0.05,
    fibre: { lf: 0.8, alpha: 5, ln0: 1.1 }, e0: 0.04, acts: { hip: 'retractor' }, hipAt: HIPR_AT,
    // (the pyriformis' line from the posterior urostyle, Collings & Richards 2019 Table 2: its extensor moment "gets stronger with
    // retraction", Collings 2022 Table 6. From the ischium, as until 15:1x, the group turned protractor below about 60 deg: C1b round 3
    // item 6, A1 item 6)
    actSrc: 'hip: Collings 2022 Table 6 (PY: extensor, stronger with retraction); Leavey 2024 Table 1 (QF, GE retract)', visible: false,
    num: G('the obturator internus (a ring round the hip that turns the femur about its length) is not modelled: a straight path cannot hold it') },
  { id: 'OE_PEC', drive: 'push', members: ['OE', 'PEC'], name: 'obturator externus and pectineus',
    path: ['ischium_vent', 'femur_mid'], belly: [0.05, 0.9], seg: 'thigh', share: 0.04,
    fibre: { lf: 0.8, alpha: 5, ln0: 1.05 }, e0: 0.04, acts: { hip: 'variable' },
    actSrc: 'OE retracts (Leavey 2024 Table 1), PEC stabilises the femur (Leavey 2024): the group is not asserted', visible: false, num: G('shared fleshy origin on the ventral ischium (Collings 2019 Table 2)') },
  { id: 'IFM', drive: 'recover', members: ['IFM'], name: 'iliofemoralis',
    path: ['ilium_vent_acet', 'femur_mid'], belly: [0.05, 0.9], seg: 'thigh', share: 0.03,
    fibre: { lf: 0.9, alpha: 0, ln0: 0.85 }, e0: 0.04, acts: { hip: 'variable' },
    actSrc: 'hip: Collings 2022 Table 6 (changes from protractor in swing to retractor in stance)', visible: false, num: G('') },
  // shank
  { id: 'PL', drive: 'push', members: ['PL'], name: 'plantaris longus',
    path: ['knee_post', 'calf', 'heel_post', 'tars_prox_plant', 'plantar_apo'], wraps: { ankle: 'post' }, belly: [0.03, 0.5], seg: 'shank', share: 0.55,
    fibre: { lf: 0.35, alpha: 25, ln0: 1.2 }, e0: 0.05, acts: { ankle: 'extensor', knee: 'variable' },
    actSrc: 'ankle: Leavey 2024 Table 1; two joints (Collings 2019)', visible: true,
    num: G('the main jumping and swimming muscle; its tendon is the catapult (R2). Fibres 0.35 of the belly: raised from 0.30 so they stay at or above 0.5 of optimal at take-off (tests/anuran-muscles.test.mjs); bounded by the validator, not measured') },
  { id: 'TiAL', drive: 'push', members: ['TiAL'], name: 'tibialis anticus longus (two heads)',
    path: ['knee_lat', 'tib_mid_ant', 'tars_prox_side'], belly: [0.05, 0.8], seg: 'shank', share: 0.17,     // (along the shank's front: CR19; A1 item 12)
    fibre: { lf: 0.5, alpha: 15, ln0: 1.0 }, e0: 0.04, acts: { ankle: 'variable' },
    actSrc: 'ankle: Leavey 2024 Table 1 groups it with the ankle extensors; it inserts on the borders of the proximal tarsals, near the heel\'s axis, so its sign is posture-dependent and not asserted until moment arms are read (R1)', visible: true, num: G('head 1 to the calcaneum, head 2 to the astragalus') },
  { id: 'TiP', drive: 'push', members: ['TiP'], name: 'tibialis posticus',
    path: ['tib_mid_post', 'heel_post', 'tars_prox_plant'], wraps: { ankle: 'post' }, belly: [0.05, 0.8], seg: 'shank', share: 0.08,     // (from the posterior shaft 0.33-1.0: CR19 Table 2; A1 item 11)
    fibre: { lf: 0.6, alpha: 15, ln0: 1.05 }, e0: 0.04, acts: { ankle: 'extensor' },     // (lf 0.5 to 0.6 with the shorter origin: a guess, bounded by the fibre validator: 0.47 of optimal at 0.5, 0.56 at 0.6)
    actSrc: 'ankle: Leavey 2024 Table 1', visible: false, num: G('') },
  { id: 'TiAB', drive: 'recover', members: ['TiAB'], name: 'tibialis anticus brevis',
    path: ['tib_mid_ant', 'tars_prox_ant'], belly: [0.05, 0.8], seg: 'shank', share: 0.07,
    fibre: { lf: 0.6, alpha: 10, ln0: 0.9 }, e0: 0.04, acts: { ankle: 'flexor' },
    actSrc: 'ankle (dorsiflexion and inversion): Leavey 2024 Table 1', visible: false, num: G('') },
  { id: 'PER_ECB', drive: 'push', members: ['PER', 'ECB'], name: 'peroneus and extensor cruris brevis',
    path: ['knee_ant', 'tib_prox_ant', 'tib_dist_lat'], wraps: { knee: 'ant' }, belly: [0.08, 0.9], seg: 'shank', share: 0.13,
    fibre: { lf: 0.6, alpha: 10, ln0: 0.95 }, e0: 0.04, acts: { knee: 'extensor' },
    actSrc: 'knee (shank): Leavey 2024 Table 1', visible: true, num: G('') },
  // the trunk (the longissimus pair)
  { id: 'LGD', trunk: true, drive: 'trunk', members: ['LD'], name: 'longissimus dorsi (epaxial: the strap along the back, sacrum to skull)',
    path: ['lgd_sacrum', 'lgd_spine', 'lgd_spineB', 'lgd_occ'], belly: [0.08, 0.92], seg: 'trunk', share: 1,
    fibre: { lf: 0.5, alpha: 0, ln0: 1.0 }, e0: 0.04, acts: { spine: 'extensor; on one side, lateral flexor toward that side' },
    actSrc: 'where it lies and what it does: the muscular-system plate of the edible frog (Hogya, refs/frog-muscles-1006); the rest is a guess', visible: true,
    num: G('mass share, fibres and tendon: no number found; unilateral it bends the trunk toward its side, both extend it') },
  // the shoulder and the forelimb (26 Dec 2026). Drives: 'reach' carries the arm forward through its swing, 'pull' draws the body up to the planted hand, 'prop' holds
  // the elbow open under load, 'grip' closes the hand, 'draw' bends the elbow, 'open' spreads it (foreExcitation)
  { id: 'DEL', fore: true, drive: 'reach', members: ['DEL_SC', 'DEL_CL', 'DEL_EP'], name: 'deltoideus (scapular, clavicular and episternal parts)',
    path: ['clavicle', 'shoulder_ant', 'delt_crest'], belly: [0.05, 0.95], seg: 'arm', share: 0.17,
    fibre: { lf: 0.75, alpha: 0, ln0: 1.0 }, e0: 0.04, acts: { shoulder: 'protractor' },
    actSrc: 'Ecker 1889 par. 55 ("draws the limb forwards"); its main burst is in the swing (Manzano 2008 Fig 7)', visible: true, num: G('share, fibres') },
  { id: 'PECT', fore: true, drive: 'pull', members: ['PEC_EP', 'PEC_ST', 'PEC_AB'], name: 'pectoralis (epicoracoid, sternal and abdominal parts)',
    path: ['sternum', 'pect_crest'], belly: [0.04, 0.92], seg: 'arm', share: 0.27,
    fibre: { lf: 0.75, alpha: 0, ln0: 1.05 }, e0: 0.04, acts: { adduction: 'adductor' },
    actSrc: 'Ecker 1889 par. 52 (draws the arms "downwards and towards each other"); most active after the hands touch down (cane toad, Akella & Gillis, SICB abstract)', visible: true, num: G('share, fibres') },
  { id: 'TRB', fore: true, drive: 'prop', members: ['TRB', 'ANC', 'SUBANC'], name: 'triceps brachii with the anconei',
    path: ['scap_post', 'tri_shaft', 'olecranon'], wraps: { elbow: 'ant' }, belly: [0.05, 0.85], seg: 'arm', share: 0.22,
    fibre: { lf: 0.5, alpha: 15, ln0: 1.05 }, e0: 0.04, acts: { elbow: 'extensor' },
    actSrc: 'Ecker 1889 par. 56, 65-66 (the anconei extend the forearm and assist the triceps); active through contact (Manzano 2008 Fig 6)', visible: true, num: G('share, fibres') },
  { id: 'FDC', fore: true, drive: 'grip', members: ['FDCL', 'FCR', 'PALM_PROF'], name: 'forearm flexors: flexor digitorum communis longus, flexor carpi radialis, palmaris profundus',
    path: ['epicondyle_med', 'forearm_flex', 'wrist_flex', 'palm_apo'], wraps: { wrist: 'palm' }, belly: [0.05, 0.62], seg: 'arm', share: 0.13,
    fibre: { lf: 0.6, alpha: 10, ln0: 1.0 }, e0: 0.04, acts: { wrist: 'flexor' },
    actSrc: 'Manzano 2008 (the flexors close the hand; active from about 50 ms after contact to 200-300 ms before the swing)', visible: true, num: G('share, fibres') },
  { id: 'LAT', fore: true, drive: 'pull', members: ['LD', 'INFRASP'], name: 'latissimus dorsi and infraspinatus (dorsalis scapulae)',
    path: ['dors_fascia', 'lat_crest'], belly: [0.05, 0.85], seg: 'arm', share: 0.11,
    fibre: { lf: 0.8, alpha: 0, ln0: 1.0 }, e0: 0.04, acts: { shoulder: 'retractor' },
    actSrc: 'attachments Ecker 1889 par. 32, 51; no action stated there: retraction read from its line (from behind the shoulder): a guess', visible: false, num: G('share, fibres') },
  { id: 'CRAD', fore: true, drive: 'draw', members: ['CRAD'], name: 'coracoradialis (sternoradialis: the frog\'s biceps)',
    path: ['epicoracoid', 'shoulder_ant', 'crad_groove', 'radius_prox'], belly: [0.03, 0.5], seg: 'arm', share: 0.06,
    fibre: { lf: 0.9, alpha: 0, ln0: 1.0 }, e0: 0.05, acts: { elbow: 'flexor' },
    actSrc: 'Ecker 1889 par. 54 ("a powerful flexor of the forearm"); its long tendon in the groove', visible: false, num: G('share, fibres') },
  { id: 'EDC', fore: true, drive: 'open', members: ['EDCL', 'ECU'], name: 'forearm extensors: extensor digitorum communis longus, extensor carpi ulnaris',
    path: ['epicondyle_lat', 'forearm_ext', 'wrist_ext', 'hand_dors'], belly: [0.05, 0.6], seg: 'arm', share: 0.04,
    fibre: { lf: 0.75, alpha: 5, ln0: 0.95 }, e0: 0.04, acts: { wrist: 'extensor' },
    actSrc: 'attachments Ecker 1889 par. 63-64, Manzano 2008 Fig 3; it spreads the hand before contact (Manzano 2008, Movement patterns)', visible: false, num: G('share, fibres') },
  // the flank wall: a thin SHEET, not a strap. `sheet` in the trunk's flesh radii: half its width across the fibres, its thickness, and how far the skin over it moves
  // (`amp`); a sheet keeps its width, so its thickness grows as its fibres shorten (not its square root), and under tension the wall draws in (`draw`, share of `amp`)
  { id: 'OBE', trunk: true, flank: true, drive: 'flank', members: ['OBE', 'TRA'], name: 'obliquus externus with the transversus (the flank wall)',
    path: ['obe_dors', 'obe_flank', 'obe_vent'], belly: [0.02, 0.98], seg: 'flank', share: 1,
    sheet: { half: 0.85, thick: 0.05, amp: 0.12, draw: 0.5 },
    fibre: { lf: 0.9, alpha: 0, ln0: 1.0 }, e0: 0.04, acts: { spine: 'on one side, lateral flexor toward that side; both, flexor and tightening of the wall' },
    actSrc: 'attachments Ecker 1889 par. 29-30; "the general effect of contracting the body cavity" (Holmes 1906 p. 256, the transversus); the bending is read from its line', visible: true,
    num: G('width, thickness and how far the wall draws in: no number found') },
];

// The cylinders tendons wrap over (musculo.js wrapLength): at the knee the aponeurosis over the femur's condyles, at the ankle (heel) the
// plantaris tendon over the calcaneum; radius in the proximal bone's flesh radius. Guesses until moment arms are read (R1).
export const ANURAN_WRAPS = {
  knee: { parent: 'thigh', child: 'shin', rho: 0.3, src: 'none yet', tag: 'guess' },
  ankle: { parent: 'shin', child: 'foot', rho: 0.35, src: 'none yet', tag: 'guess' },
  elbow: { parent: 'arm', child: 'forearm', rho: 0.35, src: 'none yet', tag: 'guess' },
  wrist: { parent: 'forearm', child: 'hand', rho: 0.30, src: 'none yet', tag: 'guess' },
};

// The visible bellies' slots in the bone texture (render/creatures/skin.js), two to a texel ([swell, slide] each), as `${id}${side}`: the hind limbs' (left, then right), the
// longissimus pair, the forelimbs' (left, right), the flank pair. The bake writes each skin vertex's two slots (_MUSC, slot / 32: no more than 32 fit), so the order is part of the
// schema: a new muscle goes at the end, and a model bound before it keeps its slots (20 and 21 the longissimus since 6 Oct, 22-31 the arms and flanks since 26 Dec 2026).
export const MAX_SLOTS = 32;
export function visibleSlots(defs = ANURAN_MUSCLES) {
  const vis = defs.filter((d) => d.visible), pair = (f) => ['L', 'R'].flatMap((s) => vis.filter(f).map((d) => d.id + s));
  const out = [...pair((d) => !d.trunk && !d.fore), ...pair((d) => d.trunk && !d.flank), ...pair((d) => d.fore), ...pair((d) => d.flank)];
  if (out.length > MAX_SLOTS) throw new Error(`${out.length} visible bellies: a skin vertex can name ${MAX_SLOTS}`);
  return out;
}

// The whole-limb numbers a species scales its muscles by (overridden per species; all guesses until the research rows land).
export const ANURAN_WHOLE = {
  // (Roberts, Abbott & Azizi 2011 Table 1, "% leg muscle", all hind-limb muscles but the iliosacral, "combined limb": read as both legs,
  // not stated, control/round-4.md: Rhinella marina 13, Osteopilus septentrionalis 18, Rana pipiens 25; a dart frog walks and hops
  // short, so the walker-hopper's; no dendrobatid number found)
  hindlimbOfBody: { value: 0.13, band: [0.13, 0.25], src: 'Roberts, Abbott & Azizi 2011, Phil Trans R Soc B 366:1488, Table 1', tag: 'scaled', note: 'hind-limb muscle mass, both legs, over body mass' },
  segOfHindlimb: { thigh: 0.58, shank: 0.42, src: 'none yet', tag: 'guess', note: 'pelvic and foot muscles not modelled yet' },
  longissimus: { value: 0.03, src: 'none yet', tag: 'guess', note: 'longissimus dorsi, both sides, over body mass (the hind limbs are 13-25 %)' },
  forelimb: { value: 0.028, src: 'none yet', tag: 'guess', note: 'shoulder and forelimb muscle, both sides, over body mass (the hind limbs are 13-25 %): the most a dart frog\'s thin upper arm holds (tests/anuran-muscles.test.mjs)' },
  sigma: { value: 21.4, unit: 'N/cm2', src: 'Roberts, Abbott & Azizi 2011 Table 1, P0 in vitro (Osteopilus; Rana 22.7, Rhinella 20.2)', tag: 'measured', note: 'the table does not name the muscle (control/round-4.md)' },
  density: { value: 1.0, unit: 'g/cm3', src: 'none yet', tag: 'guess', note: 'the whole frog, for its mass from the scan volume' },
};

// --- Frames on a baked skeleton ------------------------------------------------------------------------------------------------------
const UP = [0, 1, 0];

// Each bone's frame in the rest pose (musculo.js `frame`), keyed by bone name. The pelvis: along it vent to sacrum, `dors` the body's
// up, `out` its side (+x on the right). A leg bone: `post` the side its distal neighbour folds onto (the thigh's back, the shin's calf,
// the tarsus' sole; the leg folds in a Z, so the shin's calf faces the thigh and the tarsus' sole faces away from the shin), `dors`
// across both, toward the back.
export function anuranFrames(skel) {
  const B = skel.bones, by = Object.fromEntries(B.map((b) => [b.name, b]));
  const F = {};
  const base = (b) => ({ o: b.head, a: norm(sub(b.tail, b.head)), L: len(sub(b.tail, b.head)), r: b.r ?? 0.2 });
  const P = by.pelvis;
  if (!P) return null;
  const fp = base(P);
  fp.dors = across(UP, fp.a);
  fp.post = mul(fp.dors, -1);
  F.pelvis = fp;
  for (const n of ['spine', 'spineB', 'head']) {      // (the trunk's bones: `outR` the side toward +x, the frog's right)
    if (!by[n]) continue;
    const f = base(by[n]), o = norm(cross(across(UP, f.a), f.a));
    f.dors = across(UP, f.a); f.post = mul(f.dors, -1); f.outR = o[0] >= 0 ? o : mul(o, -1);
    F[n] = f;
  }
  // The arms: `post` the elbow's flexor side on both long bones (each faces the other), `palm` the palm's side: the baked bodies lie or sit on their palms, so the hand's is the
  // side toward the floor, and the forearm's that one carried back over the wrist. The girdle and the chest: the front trunk bone's frame at the shoulder (landmarks above).
  F.front = F.spineB ?? F.spine;
  for (const s of F.front ? ['L', 'R'] : []) {
    const ar = by['arm' + s], fa = by['forearm' + s], ha = by['hand' + s], T = F.front;
    if (!ar || !fa || !ha) continue;
    const u = base(ar), f = base(fa), h = base(ha), out = mul(T.outR, s === 'L' ? -1 : 1), fwd = mul(T.a, 1);
    u.post = across(f.a, u.a); f.post = across(mul(u.a, -1), f.a);
    h.palm = across([0, -1, 0], h.a, fwd); f.palm = norm(turnOnto(h.a, f.a, h.palm)); h.post = h.palm;
    for (const x of [u, f, h]) x.dors = norm(cross(x.a, x.post));
    const mid = add(T.o, mul(T.a, dot(sub(u.o, T.o), T.a)));
    F['girdle' + s] = { o: u.o, a: T.a, L: u.L, r: u.L, dors: T.dors, post: T.post, out };
    F['chest' + s] = { o: mid, a: T.a, L: u.L, r: T.r, dors: T.dors, post: T.post, out };
    Object.assign(F, { ['arm' + s]: u, ['forearm' + s]: f, ['hand' + s]: h });
  }
  for (const s of ['L', 'R']) {
    const th = by['thigh' + s], sh = by['shin' + s], ft = by['foot' + s], to = by['toes' + s];
    if (!th || !sh || !ft || !to) return null;
    const ft_ = base(th), fs = base(sh), ff = base(ft), fo = base(to);
    ft_.post = across(fs.a, ft_.a);                    // the shin folds onto the back of the thigh
    fs.post = across(mul(ft_.a, -1), fs.a);            // the calf faces the thigh
    ff.post = across(fs.a, ff.a);                      // the sole faces away from the shin
    fo.post = across(ff.post, fo.a);
    const side = s === 'L' ? -1 : 1;
    for (const f of [ft_, fs, ff, fo]) {
      let d = norm(cross(f.a, f.post));
      if (dot(d, fp.dors) < 0) d = mul(d, -1);
      f.dors = d;
    }
    // the pelvis' side for this hip: out = dors x along, signed by side
    F['out' + s] = mul(norm(cross(fp.dors, fp.a)), side * Math.sign(norm(cross(fp.dors, fp.a))[0] || 1));
    Object.assign(F, { ['thigh' + s]: ft_, ['shin' + s]: fs, ['foot' + s]: ff, ['toes' + s]: fo });
  }
  return F;
}

// v turned by the shortest arc that takes unit a onto unit b
function turnOnto(a, b, v) {
  const n = cross(a, b), s = len(n), c = dot(a, b);
  return s < 1e-6 ? v : rotv(mul(n, 1 / s), Math.atan2(s, c), v);
}
// The bone (its name) a landmark is carried by, for side s: the girdle rides the scapula when the skeleton has one, else the front trunk bone, as the chest does.
function boneOf(lm, s, has) {
  const front = has('spineB') ? 'spineB' : 'spine';
  if (lm.bone === 'front' || lm.bone === 'chest') return front;
  if (lm.bone === 'girdle') return has('scapula' + s) ? 'scapula' + s : front;
  return lm.bone === 'pelvis' || lm.trunk ? lm.bone : lm.bone + s;
}

// A landmark's rest position (cm) for side s ('L' or 'R') of a skeleton, from its frames.
export function landmarkAt(skel, F, id, s, L = ANURAN_LANDMARKS) {
  let lm = L[id];
  if (!lm) throw new Error(`no landmark ${id}`);
  if (lm.trunk) {
    if (lm.t1 != null && !F.spineB) lm = { ...lm, t: lm.t1 };        // (its place on a trunk of one bone)
    const f = F[lm.bone], out = lm.bone === 'pelvis' ? F['out' + s] : mul(f.outR, s === 'L' ? -1 : 1);
    return framePoint({ o: f.o, a: f.a, L: f.L, r: f.r, post: f.post, dors: f.dors, out }, lm);
  }
  if (lm.bone === 'pelvis') {
    const fp = F.pelvis, out = F['out' + s];
    const hip = skel.bones.find((b) => b.name === 'thigh' + s).head;
    const o = lm.at === 'hip' ? hip : fp.o;
    // a hip landmark keeps the hip's height and side, then moves along the pelvis' axis and across it
    return framePoint({ o, a: fp.a, L: fp.L, r: fp.r, post: fp.post, dors: fp.dors, out }, { t: lm.t, dors: lm.dors, out: lm.at === 'axis' ? 0 : lm.out });
  }
  const f = F[lm.bone + s], p = framePoint(f, lm);
  return lm.palm ? add(p, mul(f.palm, lm.palm * f.r)) : p;
}

// The muscles of a baked anuran skeleton, both sides, in the rest pose: [{ id, side, def, pts: [{ bone (index), p (cm) }], L0 (cm) }].
// `defs`: the template, or a species' copy with its overrides.
export function anuranMuscleSet(skel, defs = ANURAN_MUSCLES, L = ANURAN_LANDMARKS) {
  const F = anuranFrames(skel);
  if (!F) return null;
  const idx = Object.fromEntries(skel.bones.map((b, i) => [b.name, i]));
  const out = [];
  const has = (n) => idx[n] != null;
  for (const s of ['L', 'R']) {
    for (const def of defs) {
      if (def.fore && !F['arm' + s]) continue;
      const pts = def.path.filter((id) => !(L[id].optional && idx[L[id].bone] == null)).map((id) => ({ bone: idx[boneOf(L[id], s, has)], p: landmarkAt(skel, F, id, s, L), id }));
      out.push({ id: def.id, side: s, def, pts, L0: pathLength(pts.map((q) => q.p)) });
    }
  }
  return out;
}

// A muscle's path length in a pose. `at(b, p)`: rest point p of bone b to its posed position (skeleton.js applyBone on a pose's
// packed row, or the identity for the rest pose). Segments between two bones across a wrapped joint go round its cylinder: centre the
// child's posed head, axis the hinge's (the rest axis carried by the parent), the inside of the fold the two bones' flexor sides.
// `cache` (optional, one per pose): the wraps' cylinders, made once a pose and side instead of once a muscle.
export function musclePathLength(m, skel, at, F = null, W = ANURAN_WRAPS, cache = null) {
  const pts = m.pts, B = skel.bones;
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const P = at(pts[i - 1].bone, pts[i - 1].p), Q = at(pts[i].bone, pts[i].p);
    const wr = m.def.wraps && jointBetween(skel, pts[i - 1].bone, pts[i].bone);
    if (wr && m.def.wraps[wr]) {
      const g = cache ? (cache[wr + m.side] ??= wrapGeom(skel, F ?? (m._F ??= anuranFrames(skel)), wr, m.side, at, W)) : wrapGeom(skel, F ?? (m._F ??= anuranFrames(skel)), wr, m.side, at, W);
      s += wrapLength(P, Q, g.C, g.n, g.rho, g.inside);
    } else s += len(sub(Q, P));
  }
  return s;
}
const jointOf = { thigh: 'hip', shin: 'knee', foot: 'ankle', toes: 'tarsus', forearm: 'elbow', hand: 'wrist' };
const FORE_CHAIN = ['arm', 'forearm', 'hand'];
function jointBetween(skel, b0, b1) {
  const n0 = skel.bones[b0].name.replace(/[LR]$/, ''), n1 = skel.bones[b1].name.replace(/[LR]$/, '');
  const order = FORE_CHAIN.includes(n0) ? FORE_CHAIN : ['pelvis', 'thigh', 'shin', 'foot', 'toes'], i0 = order.indexOf(n0), i1 = order.indexOf(n1);
  if (i0 < 0 || i1 < 0 || Math.abs(i1 - i0) !== 1) return null;
  return jointOf[order[Math.max(i0, i1)]];
}
// The wrap's cylinder in a pose: centre, unit axis, radius (cm) and the inside of the fold (a direction).
const WRAPIX = new WeakMap();          // per skeleton: the parent and child bone indices of each wrap and side (found once)
export function wrapGeom(skel, F, joint, s, at, W = ANURAN_WRAPS) {
  const w = W[joint], B = skel.bones;
  let M = WRAPIX.get(skel);
  if (!M) WRAPIX.set(skel, (M = {}));
  const key = joint + s, ix = (M[key] ??= [B.findIndex((b) => b.name === w.parent + s), B.findIndex((b) => b.name === w.child + s)]);
  const ip = ix[0], ic = ix[1], fp = F[w.parent + s], fc = F[w.child + s];
  const C = at(ic, B[ic].head);
  const dirAt = (b, o, d) => sub(at(b, add(o, d)), at(b, o));       // a rest direction carried by bone b's pose
  if (joint === 'wrist') {                      // (its axis across the forearm and the palm: a hand in line with the forearm has no fold to read it from; the tendons avoid the back of the hand)
    const back = add(dirAt(ip, B[ic].head, mul(fp.palm, -1)), dirAt(ic, B[ic].head, mul(fc.palm, -1)));
    return { C, n: norm(dirAt(ip, B[ic].head, norm(cross(fp.a, fp.palm)))), rho: w.rho * fp.r, inside: len(back) > 1e-6 ? norm(back) : dirAt(ip, B[ic].head, mul(fp.palm, -1)) };
  }
  const n = norm(dirAt(ip, B[ic].head, norm(cross(fp.a, fc.a))));
  // the inside of the fold: the knee's between the thigh's back and the calf; the ankle's between the shin's front and the instep
  const sp = joint === 'knee' || joint === 'elbow' ? 1 : -1;
  const inside = add(mul(dirAt(ip, B[ic].head, fp.post), sp), mul(dirAt(ic, B[ic].head, fc.post), sp));
  return { C, n, rho: w.rho * fp.r, inside: len(inside) > 1e-6 ? norm(inside) : mul(dirAt(ip, B[ic].head, fp.post), sp) };
}

// A pose with one joint of side s turned by `angle` (rad) more: the bones below it rotate about it. hip: protraction (about the pelvis'
// up, + swings the knee toward the head); knee, heel: flexion (about the hinge, + folds it further). `at`: the pose to start from.
// shoulder: protraction about the trunk's up (+ carries the elbow toward the head); adduction about the trunk's length (+ carries it down and in); elbow: flexion; wrist: + toward the palm.
// For the tests and tools (moment arms, ranges); the game poses bones in render/creatures/skeleton.js.
export function turnJoint(skel, joint, s, angle, at = (b, p) => p, F = anuranFrames(skel)) {
  const B = skel.bones, idx = (n) => B.findIndex((b) => b.name === n + s);
  const chain = { hip: ['thigh', 'shin', 'foot', 'toes'], knee: ['shin', 'foot', 'toes'], ankle: ['foot', 'toes'],
    shoulder: ['arm', 'forearm', 'hand', 'fingers'], adduction: ['arm', 'forearm', 'hand', 'fingers'], elbow: ['forearm', 'hand', 'fingers'], wrist: ['hand', 'fingers'] }[joint].map(idx).filter((i) => i >= 0);
  const child = chain[0], front = B.some((b) => b.name === 'spineB') ? 'spineB' : 'spine', parentName = { hip: 'pelvis', knee: 'thigh', ankle: 'shin', shoulder: front, adduction: front, elbow: 'arm', wrist: 'forearm' }[joint];
  const ip = ['pelvis', front].includes(parentName) ? B.findIndex((b) => b.name === parentName) : idx(parentName);
  const C = at(child, B[child].head), dirAt = (b, d) => sub(at(b, add(B[child].head, d)), at(b, B[child].head));
  let n, sign = 1;
  if (joint === 'hip') {
    n = norm(dirAt(ip, F.pelvis.dors));
    const k = sub(at(child, B[child].tail), C), fwd = norm(dirAt(ip, F.pelvis.a));
    sign = dot(cross(n, k), fwd) >= 0 ? 1 : -1;            // + swings the knee toward the head
  } else if (joint === 'shoulder' || joint === 'adduction') {
    const T = F.front, k = sub(at(child, B[child].tail), C), to = norm(dirAt(ip, joint === 'shoulder' ? T.a : mul(T.dors, -1)));
    n = norm(dirAt(ip, joint === 'shoulder' ? T.dors : T.a));
    sign = dot(cross(n, k), to) >= 0 ? 1 : -1;
  } else if (joint === 'wrist') {
    const f = F['forearm' + s]; n = norm(dirAt(ip, cross(f.a, f.palm)));
  } else {
    const fp = F[parentName + s], fc = F[B[child].name];
    n = norm(dirAt(ip, cross(fp.a, fc.a)));
    const pa = norm(dirAt(ip, fp.a)), ca = norm(dirAt(child, fc.a)), ca2 = rotv(n, 0.01, ca);
    sign = Math.acos(Math.max(-1, Math.min(1, dot(pa, ca2)))) > Math.acos(Math.max(-1, Math.min(1, dot(pa, ca)))) ? 1 : -1;
  }
  const set = new Set(chain), th = angle * sign;
  return (b, p) => { const q = at(b, p); return set.has(b) ? add(C, rotv(n, th, sub(q, C))) : q; };
}
const rotv = (n, t, v) => {
  const c = Math.cos(t), s = Math.sin(t), k = dot(n, v) * (1 - c), x = cross(n, v);
  return [v[0] * c + x[0] * s + n[0] * k, v[1] * c + x[1] * s + n[1] * k, v[2] * c + x[2] * s + n[2] * k];
};
// The femur's protraction in a pose (deg in the pelvis' horizontal plane: 0 straight back along the body, 90 straight out to the side,
// 180 straight forward), the angle Collings et al. 2022 set their femur at (10, 45, 90, 135).
export function protractionAt(skel, s, at = (b, p) => p, F = anuranFrames(skel)) {
  const B = skel.bones, i = B.findIndex((b) => b.name === 'thigh' + s), ip = B.findIndex((b) => b.name === 'pelvis');
  const k = sub(at(i, B[i].tail), at(i, B[i].head));
  const up = norm(sub(at(ip, add(F.pelvis.o, F.pelvis.dors)), at(ip, F.pelvis.o))), fwd = norm(sub(at(ip, add(F.pelvis.o, F.pelvis.a)), at(ip, F.pelvis.o)));
  const h = norm(sub(k, mul(up, dot(k, up))));
  return (Math.acos(Math.max(-1, Math.min(1, -dot(h, fwd)))) * 180) / Math.PI;
}
// A muscle's moment arm (cm) about a joint in a pose: + flexes (hip: protracts), - extends (retracts).
export function momentArmAt(m, skel, joint, at = (b, p) => p, h = 0.01) {
  const F = m._F ??= anuranFrames(skel);
  const L = (a) => musclePathLength(m, skel, turnJoint(skel, joint, m.side, a, at, F), F);
  return -(L(h) - L(-h)) / (2 * h);
}
// A joint's fold (deg between the parent bone and the child, 0 straight, 180 folded back) in a pose: knee, ankle (the crural-tarsal joint, the rig's heel).
export function foldAt(skel, joint, s, at = (b, p) => p) {
  const B = skel.bones, idx = (n) => B.findIndex((b) => b.name === n + s);
  const [pn, cn] = { knee: ['thigh', 'shin'], ankle: ['shin', 'foot'], elbow: ['arm', 'forearm'], wrist: ['forearm', 'hand'] }[joint];
  const d = (i) => norm(sub(at(i, B[i].tail), at(i, B[i].head)));
  return (Math.acos(Math.max(-1, Math.min(1, dot(d(idx(pn)), d(idx(cn)))))) * 180) / Math.PI;
}

// A muscle's mechanics in a skeleton (musculo.js fibreState): its belly at rest is `belly` of its rest path, its fibres there `fibre.lf`
// of the belly and `fibre.ln0` of their optimal length; the tendon takes the rest of the path, just slack at rest. F0 from its mass
// (g) and the specific tension (N/cm²) when given, else 1 (forces then come out in units of F0).
export function muscleUnit(mu, skel, massG = 0, sigma = ANURAN_WHOLE.sigma.value) {
  const d = mu.def, L0 = musclePathLength(mu, skel, (b, p) => p), lb = (d.belly[1] - d.belly[0]) * L0;
  const lfr = d.fibre.lf * lb, lopt = lfr / d.fibre.ln0, a0 = (d.fibre.alpha * Math.PI) / 180;
  const sinR = Math.min(0.95, (lopt * Math.sin(a0)) / lfr), lts = L0 - lfr * Math.sqrt(1 - sinR * sinR);
  const F0 = massG > 0 ? ((massG * Math.cos(a0)) / (1.06 * lopt)) * sigma : 1;
  return { lopt, lts, alpha: a0, e0: d.e0, F0, L0, lb };
}

// What the nervous system asks of a muscle (excitation 0 ... 1) in a motion: ctx { mode: 'sit' | 'walk' | 'hop' | 'swim' | 'leap',
// t: 0 ... 1 through it }. The take-off and the kick's thrust fire the 'push' muscles; the flight and the recovery fold the legs with
// the 'recover' ones; the landing braces with the push muscles; at rest a low tone. A guess in the shape of the jump EMG (extensors
// active through the push, flexors after take-off) until R2's timings land.
// The activation modes of one hind leg, from its own phase t (0 = cock, the diamond fold; ctx.amp 0 ... 1 scales the phasic part above
// tone). Windows = frame (W2 clip 3: swing 0.25 of the cycle, stretch at 0.45-0.60; W1 clip 2); every height = guess.
export function moveExcitation(def, ctx) {
  const t = (ctx.t ?? 0) - Math.floor(ctx.t ?? 0), amp = ctx.amp ?? 1, tone = MOTOR.tone;
  let push, rec;
  if (t < 0.25) { push = tone; rec = 0.5; }                                             // swing: the diamond fold (guess)
  else if (t < (ctx.mode === 'climb' ? 0.45 : 0.40)) { push = 0.2; rec = 0.2; }         // placing the pad (guess)
  else if (ctx.mode === 'climb' && t < 0.60) { push = 1; rec = tone; }                  // the stretch (guess)
  else { push = 0.35; rec = tone; }                                                      // stance, holding the load (guess)
  const a = def.id === 'IFB' ? 0.5 * (push + rec) : def.drive === 'push' ? push : rec;
  return tone + amp * (a - tone);
}
export const MOTOR = { tone: 0.05, src: 'none yet', tag: 'guess' };
// The longissimus on one side (ctx.side -1 left / +1 right) from the trunk's own channels (stroke.trunk, degrees: yaw > 0 turns the head to the
// right, pitch > 0 tips the nose down): it fires with the trunk's bend toward its side (up to the spine's 25 deg) and with the back's
// extension (nose up, up to 20 deg), both guesses; at rest a low tone.
export function trunkExcitation(ctx) {
  const side = ctx.side ?? 1, lat = Math.min(1, Math.max(0, side * (ctx.yaw ?? 0)) / 25), ext = Math.min(1, Math.max(0, -(ctx.pitch ?? 0)) / 20);
  return Math.min(1, MOTOR.tone + 0.8 * lat + 0.5 * ext);
}
// The flank wall on one side: it bends the trunk toward its side with the longissimus, folds it (nose down) where the longissimus lifts it, and braces the belly while the
// limbs load the body (`load`: the climb's and the step's stance, a launch, a landing). Read from its line and Holmes 1906; every height a guess.
export function flankExcitation(ctx) {
  const side = ctx.side ?? 1, lat = Math.min(1, Math.max(0, side * (ctx.yaw ?? 0)) / 25), flex = Math.min(1, Math.max(0, ctx.pitch ?? 0) / 20), t = ctx.t ?? 0;
  const load = ctx.mode === 'climb' ? 0.3 * (ctx.amp ?? 1) : ctx.mode === 'step' || ctx.mode === 'turn' ? 0.15 * (ctx.amp ?? 1) : ctx.mode === 'walk' ? 0.12
    : ctx.mode === 'lunge' ? 0.3 * (ctx.amp ?? 1) : ctx.mode === 'swim' ? 0.35 * bump(frac01(t), -0.02, 0.18) : ctx.mode === 'hop' || ctx.mode === 'leap' ? 0.4 * bump(t, -0.1, HOP.push) + 0.4 * bump(t, HOP.fold, 1.1) : 0;
  return Math.min(1, MOTOR.tone + 0.6 * lat + 0.35 * flex + load);
}

// The forelimb's muscles through one arm's own cycle, `f` 0 ... 1 as the gaits count it (util/climb.js: swing to 0.25, placed by 0.30, the pull 0.30-0.80, lift-off at 1). When each
// fires is measured on walking tree frogs (Manzano, Abdala & Herrel 2008: swing 0.29 of 0.97 s and 0.53 of 1.72 s a cycle, 0.30 of it both): the deltoid in the swing and again in the
// stance, the triceps through contact, the hand's flexors from about 50 ms after contact to 200-300 ms before the swing, the extensors spreading the hand before contact. That the
// pectoralis and latissimus draw the body up through the pull is read from their lines (no EMG found). How hard each fires: guesses.
const frac01 = (t) => t - Math.floor(t);
const EDGE = 0.05;            // (of a cycle: a muscle's activation rises and falls, it does not switch)
const ramp = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const bump = (t, a, b) => ramp((t - a) / EDGE) * (1 - ramp((t - b) / EDGE));       // 0 outside a ... b + EDGE, 1 between
const cyc = (t, a, b) => bump(t, a, b) + bump(t - 1, a, b) + bump(t + 1, a, b);     // (the same on a cycle that closes)
const ARM_CYCLE = {
  reach: (t) => 0.85 * cyc(t, -0.03, 0.24) + 0.35 * cyc(t, 0.45, 0.65),
  pull: (t) => cyc(t, 0.30, 0.76),
  prop: (t) => 0.55 * cyc(t, 0.24, 0.92) + 0.15 * cyc(t, 0.05, 0.12),
  grip: (t) => 0.9 * cyc(t, 0.33, 0.82),
  draw: (t) => 0.4 * cyc(t, -0.02, 0.14) + 0.7 * cyc(t, 0.42, 0.78),
  open: (t) => 0.7 * cyc(t, 0.12, 0.28) + 0.3 * cyc(t, 0.55, 0.65),
};
// (on the flat the arms carry and steer, the hind legs push: the pull and the grip are light)
const LEVEL = { reach: 0.6, pull: 0.35, prop: 0.8, grip: 0.45, draw: 0.6, open: 0.6 };
// A hop: "no muscles exhibited high levels of activity in the initial phase of takeoff", most peak in the air near touchdown (cane toad, Akella & Gillis 2011, abstract); the
// anconeus fires for 29 ms at take-off (Duman et al. 2023) and from about 0.1 s before the hands meet the ground until into the landing (Cox et al. 2018), the pectoralis most after it.
const ARM_HOP = {
  reach: (t) => 0.5 * bump(t, HOP.push, 0.55) + 0.7 * bump(t, 0.62, 0.86),
  pull: (t) => 0.9 * bump(t, HOP.fold, 1.1),
  prop: (t) => 0.4 * bump(t, HOP.push - 0.03, HOP.push + 0.08) + 0.9 * bump(t, HOP.fold - 0.15, 1.1),
  grip: (t) => 0.5 * bump(t, HOP.fold - 0.06, 1.1),
  draw: (t) => 0.4 * bump(t, HOP.push, 0.35) + 0.5 * bump(t, HOP.fold - 0.1, 1.1),
  open: (t) => 0.5 * bump(t, 0.6, HOP.fold),
};
// Swimming the arms sweep back over the kick's first half and are carried forward as the legs draw up (util/gait.js armOpen): the pull at the kick, the deltoid through the draw.
const ARM_SWIM = {
  reach: (t) => 0.5 * cyc(t, 0.58, 0.88), pull: (t) => 0.5 * cyc(t, -0.03, 0.08), prop: (t) => 0.25 * cyc(t, 0, 0.12),
  grip: () => 0, draw: (t) => 0.3 * cyc(t, 0.6, 0.9), open: (t) => 0.2 * cyc(t, 0.6, 0.9),
};
export function foreExcitation(def, ctx) {
  const k = def.drive, tone = MOTOR.tone, up = (a) => Math.min(1, tone + (1 - tone) * a), t = ctx.t ?? 0, f = frac01(ctx.f ?? t), amp = ctx.fAmp ?? ctx.amp ?? 1;
  switch (ctx.mode) {
    case 'climb': return up(amp * ARM_CYCLE[k](f));
    case 'step': case 'turn': return up(amp * LEVEL[k] * ARM_CYCLE[k](f));
    case 'walk': return ctx.f == null ? 0.2 : up(amp * LEVEL[k] * ARM_CYCLE[k](f));
    case 'hop': case 'leap': return up(ARM_HOP[k](t));
    case 'swim': return up(ARM_SWIM[k](f));
    case 'lunge': return up((ctx.amp ?? 1) * (k === 'prop' ? 0.6 : k === 'pull' ? 0.4 : k === 'grip' ? 0.3 : 0));      // (the arms hold the front of the body as it tips over them)
    default: return k === 'prop' ? up(0.08) : tone;                                                                 // (sitting, the elbows carry the raised front: guess)
  }
}

export function excitation(def, ctx) {
  if (def.drive === 'trunk') return trunkExcitation(ctx);
  if (def.drive === 'flank') return flankExcitation(ctx);
  if (def.fore) return foreExcitation(def, ctx);
  const push = def.drive === 'push', t = ctx.t ?? 0, tone = MOTOR.tone;
  switch (ctx.mode) {
    case 'hop': case 'leap':
      if (t < HOP.push) return push ? 1 : tone;
      if (t < HOP.fold) return push ? tone : 0.5;
      return push ? 0.5 : 0.2;
    case 'swim':
      if (t < 0.16) return push ? 1 : tone;              // the thrust (util/gait.js STROKE.thrust)
      if (t < 0.6) return tone;                          // the glide
      return push ? tone : 0.5;                          // drawing the legs up
    case 'walk': return 0.2;
    case 'lunge': return tone + (ctx.amp ?? 1) * ((push ? 0.8 : tone) - tone);      // (the strike: the hind legs open over planted feet)
    case 'step': case 'climb': case 'turn': return moveExcitation(def, ctx);
    default: return tone;
  }
}

// The joints a muscle crosses, from the bones its path runs over (hip: pelvis to thigh; knee: thigh to shin; ankle: shin to the tarsus).
export function crossedJoints(m, skel) {
  if (m.def.trunk) return [];                       // (it crosses the spine's joints, not a limb's: tests/trunk-muscles.test.mjs)
  const names = m.pts.map((q) => skel.bones[q.bone].name.replace(/[LR]$/, ''));
  if (m.def.fore) {
    const at = names.map((n) => FORE_CHAIN.indexOf(n)), a = Math.min(...at), b = Math.max(...at);      // (-1: the trunk or the scapula)
    return [...(a < 0 ? ['shoulder', 'adduction'] : []), ...(a <= 0 && b >= 1 ? ['elbow'] : []), ...(a <= 1 && b >= 2 ? ['wrist'] : [])];
  }
  const order = ['pelvis', 'thigh', 'shin', 'foot', 'toes'];
  const lo = Math.min(...names.map((n) => order.indexOf(n))), hi = Math.max(...names.map((n) => order.indexOf(n)));
  const J = [];
  if (lo <= 0 && hi >= 1) J.push('hip');
  if (lo <= 1 && hi >= 2) J.push('knee');
  if (lo <= 2 && hi >= 3) J.push('ankle');
  if (lo <= 3 && hi >= 4) J.push('tarsus');
  return J;
}
