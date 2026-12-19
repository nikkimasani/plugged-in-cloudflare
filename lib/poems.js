// Famous poems for the show, all published before 1929 (public
// domain in the US). One a day, the one used longest ago first; seasonal poems
// only in their months. `about` is for our records, never read aloud.

export const POEMS = [
  {
    title: 'Stopping by Woods on a Snowy Evening', author: 'Robert Frost', season: [12, 1],
    about: 'pausing in the snow, with promises to keep',
    lines: [
      'Whose woods these are I think I know.', 'His house is in the village though;',
      'He will not see me stopping here', 'To watch his woods fill up with snow.',
      'My little horse must think it queer', 'To stop without a farmhouse near',
      'Between the woods and frozen lake', 'The darkest evening of the year.',
      'He gives his harness bells a shake', 'To ask if there is some mistake.',
      'The only other sound’s the sweep', 'Of easy wind and downy flake.',
      'The woods are lovely, dark and deep,', 'But I have promises to keep,',
      'And miles to go before I sleep,', 'And miles to go before I sleep.',
    ],
  },
  {
    title: '“Hope” is the thing with feathers', author: 'Emily Dickinson',
    about: 'hope as a small bird that never stops singing',
    lines: [
      '“Hope” is the thing with feathers –', 'That perches in the soul –',
      'And sings the tune without the words –', 'And never stops – at all –',
      'And sweetest – in the Gale – is heard –', 'And sore must be the storm –',
      'That could abash the little Bird', 'That kept so many warm –',
      'I’ve heard it in the chillest land –', 'And on the strangest Sea –',
      'Yet – never – in Extremity,', 'It asked a crumb – of me.',
    ],
  },
  {
    title: 'Mother to Son', author: 'Langston Hughes',
    about: 'a mother tells her son to keep climbing',
    lines: [
      'Well, son, I’ll tell you:', 'Life for me ain’t been no crystal stair.',
      'It’s had tacks in it,', 'And splinters,', 'And boards torn up,',
      'And places with no carpet on the floor –', 'Bare.',
      'But all the time', 'I’se been a-climbin’ on,', 'And reachin’ landin’s,',
      'And turnin’ corners,', 'And sometimes goin’ in the dark', 'Where there ain’t been no light.',
      'So boy, don’t you turn back.', 'Don’t you set down on the steps',
      '’Cause you finds it’s kinder hard.', 'Don’t you fall now –',
      'For I’se still goin’, honey,', 'I’se still climbin’,',
      'And life for me ain’t been no crystal stair.',
    ],
  },
  {
    title: 'The Lake Isle of Innisfree', author: 'W. B. Yeats',
    about: 'hearing a faraway quiet place while standing on a city street',
    lines: [
      'I will arise and go now, and go to Innisfree,',
      'And a small cabin build there, of clay and wattles made;',
      'Nine bean-rows will I have there, a hive for the honey-bee,',
      'And live alone in the bee-loud glade.',
      'And I shall have some peace there, for peace comes dropping slow,',
      'Dropping from the veils of the morning to where the cricket sings;',
      'There midnight’s all a glimmer, and noon a purple glow,',
      'And evening full of the linnet’s wings.',
      'I will arise and go now, for always night and day',
      'I hear lake water lapping with low sounds by the shore;',
      'While I stand on the roadway, or on the pavements grey,',
      'I hear it in the deep heart’s core.',
    ],
  },
  {
    title: 'Dust of Snow', author: 'Robert Frost',
    about: 'a small moment that changes a bad day',
    lines: [
      'The way a crow', 'Shook down on me', 'The dust of snow', 'From a hemlock tree',
      'Has given my heart', 'A change of mood', 'And saved some part', 'Of a day I had rued.',
    ],
  },
  {
    title: 'Barter', author: 'Sara Teasdale',
    about: 'life has loveliness to sell; spend everything on it',
    lines: [
      'Life has loveliness to sell,', 'All beautiful and splendid things,',
      'Blue waves whitened on a cliff,', 'Soaring fire that sways and sings,',
      'And children’s faces looking up', 'Holding wonder like a cup.',
      'Life has loveliness to sell,', 'Music like a curve of gold,',
      'Scent of pine trees in the rain,', 'Eyes that love you, arms that hold,',
      'And for your spirit’s still delight,', 'Holy thoughts that star the night.',
      'Spend all you have for loveliness,', 'Buy it and never count the cost;',
      'For one white singing hour of peace', 'Count many a year of strife well lost,',
      'And for a breath of ecstasy', 'Give all you have been, or could be.',
    ],
  },
  {
    title: 'A Time to Talk', author: 'Robert Frost',
    about: 'putting down work to visit with a friend',
    lines: [
      'When a friend calls to me from the road', 'And slows his horse to a meaning walk,',
      'I don’t stand still and look around', 'On all the hills I haven’t hoed,',
      'And shout from where I am, What is it?', 'No, not as there is a time to talk.',
      'I thrust my hoe in the mellow ground,', 'Blade-end up and five feet tall,',
      'And plod: I go up to the stone wall', 'For a friendly visit.',
    ],
  },
  {
    title: 'I Hear America Singing', author: 'Walt Whitman',
    about: 'everyone singing their own work',
    lines: [
      'I hear America singing, the varied carols I hear,',
      'Those of mechanics, each one singing his as it should be blithe and strong,',
      'The carpenter singing his as he measures his plank or beam,',
      'The mason singing his as he makes ready for work, or leaves off work,',
      'The boatman singing what belongs to him in his boat, the deckhand singing on the steamboat deck,',
      'The shoemaker singing as he sits on his bench, the hatter singing as he stands,',
      'The wood-cutter’s song, the ploughboy’s on his way in the morning, or at noon intermission or at sundown,',
      'The delicious singing of the mother, or of the young wife at work, or of the girl sewing or washing,',
      'Each singing what belongs to him or her and to none else,',
      'The day what belongs to the day – at night the party of young fellows, robust, friendly,',
      'Singing with open mouths their strong melodious songs.',
    ],
  },
  {
    title: 'If I can stop one heart from breaking', author: 'Emily Dickinson',
    about: 'a life is worth it if it helps one person',
    lines: [
      'If I can stop one heart from breaking,', 'I shall not live in vain;',
      'If I can ease one life the aching,', 'Or cool one pain,',
      'Or help one fainting robin', 'Unto his nest again,', 'I shall not live in vain.',
    ],
  },
  {
    title: 'The Negro Speaks of Rivers', author: 'Langston Hughes',
    about: 'a soul grown deep like ancient rivers',
    lines: [
      'I’ve known rivers:',
      'I’ve known rivers ancient as the world and older than the flow of human blood in human veins.',
      'My soul has grown deep like the rivers.',
      'I bathed in the Euphrates when dawns were young.',
      'I built my hut near the Congo and it lulled me to sleep.',
      'I looked upon the Nile and raised the pyramids above it.',
      'I heard the singing of the Mississippi when Abe Lincoln went down to New Orleans, and I’ve seen its muddy bosom turn all golden in the sunset.',
      'I’ve known rivers:', 'Ancient, dusky rivers.',
      'My soul has grown deep like the rivers.',
    ],
  },
  {
    title: 'Nothing Gold Can Stay', author: 'Robert Frost',
    about: 'the first, best moments are brief',
    lines: [
      'Nature’s first green is gold,', 'Her hardest hue to hold.',
      'Her early leaf’s a flower;', 'But only so an hour.',
      'Then leaf subsides to leaf.', 'So Eden sank to grief,',
      'So dawn goes down to day.', 'Nothing gold can stay.',
    ],
  },
  {
    title: 'Fog', author: 'Carl Sandburg',
    about: 'fog arriving like a cat',
    lines: ['The fog comes', 'on little cat feet.', 'It sits looking', 'over harbor and city', 'on silent haunches', 'and then moves on.'],
  },
  {
    title: 'I’m Nobody! Who are you?', author: 'Emily Dickinson',
    about: 'the relief of being nobody together',
    lines: [
      'I’m nobody! Who are you?', 'Are you nobody, too?',
      'Then there’s a pair of us – don’t tell!', 'They’d banish us, you know.',
      'How dreary to be somebody!', 'How public, like a frog',
      'To tell your name the livelong day', 'To an admiring bog!',
    ],
  },
  {
    title: 'Sonnet 29', author: 'William Shakespeare',
    about: 'feeling low, then remembering the person you love',
    lines: [
      'When, in disgrace with fortune and men’s eyes,', 'I all alone beweep my outcast state,',
      'And trouble deaf heaven with my bootless cries,', 'And look upon myself and curse my fate,',
      'Wishing me like to one more rich in hope,', 'Featured like him, like him with friends possessed,',
      'Desiring this man’s art and that man’s scope,', 'With what I most enjoy contented least;',
      'Yet in these thoughts myself almost despising,', 'Haply I think on thee, and then my state,',
      'Like to the lark at break of day arising', 'From sullen earth, sings hymns at heaven’s gate;',
      'For thy sweet love remembered such wealth brings', 'That then I scorn to change my state with kings.',
    ],
  },
  {
    title: 'The Road Not Taken', author: 'Robert Frost',
    about: 'choosing a road, and how the story gets told later',
    lines: [
      'Two roads diverged in a yellow wood,', 'And sorry I could not travel both',
      'And be one traveler, long I stood', 'And looked down one as far as I could',
      'To where it bent in the undergrowth;',
      'Then took the other, as just as fair,', 'And having perhaps the better claim,',
      'Because it was grassy and wanted wear;', 'Though as for that the passing there',
      'Had worn them really about the same,',
      'And both that morning equally lay', 'In leaves no step had trodden black.',
      'Oh, I kept the first for another day!', 'Yet knowing how way leads on to way,',
      'I doubted if I should ever come back.',
      'I shall be telling this with a sigh', 'Somewhere ages and ages hence:',
      'Two roads diverged in a wood, and I –', 'I took the one less traveled by,',
      'And that has made all the difference.',
    ],
  },
  {
    title: 'First Fig and Second Fig', author: 'Edna St. Vincent Millay',
    about: 'living brightly, building boldly',
    lines: [
      'My candle burns at both ends;', 'It will not last the night;',
      'But ah, my foes, and oh, my friends –', 'It gives a lovely light!',
      'Safe upon the solid rock the ugly houses stand:',
      'Come and see my shining palace built upon the sand!',
    ],
  },
  {
    title: 'The Red Wheelbarrow', author: 'William Carlos Williams',
    about: 'how much depends on one ordinary sight',
    lines: ['so much depends', 'upon', 'a red wheel', 'barrow', 'glazed with rain', 'water', 'beside the white', 'chickens.'],
  },
  {
    title: 'Dreams', author: 'Langston Hughes',
    about: 'hold on to dreams',
    lines: [
      'Hold fast to dreams', 'For if dreams die', 'Life is a broken-winged bird', 'That cannot fly.',
      'Hold fast to dreams', 'For when dreams go', 'Life is a barren field', 'Frozen with snow.',
    ],
  },
  {
    title: 'I Wandered Lonely as a Cloud', author: 'William Wordsworth',
    about: 'remembered daffodils that brighten a quiet moment',
    lines: [
      'I wandered lonely as a cloud', 'That floats on high o’er vales and hills,',
      'When all at once I saw a crowd,', 'A host, of golden daffodils;',
      'Beside the lake, beneath the trees,', 'Fluttering and dancing in the breeze.',
      'Continuous as the stars that shine', 'And twinkle on the milky way,',
      'They stretched in never-ending line', 'Along the margin of a bay:',
      'Ten thousand saw I at a glance,', 'Tossing their heads in sprightly dance.',
      'The waves beside them danced; but they', 'Out-did the sparkling waves in glee:',
      'A poet could not but be gay,', 'In such a jocund company:',
      'I gazed – and gazed – but little thought', 'What wealth the show to me had brought:',
      'For oft, when on my couch I lie', 'In vacant or in pensive mood,',
      'They flash upon that inward eye', 'Which is the bliss of solitude;',
      'And then my heart with pleasure fills,', 'And dances with the daffodils.',
    ],
  },
  {
    title: 'Sonnet 18', author: 'William Shakespeare',
    about: 'shall I compare thee to a summer’s day',
    lines: [
      'Shall I compare thee to a summer’s day?', 'Thou art more lovely and more temperate:',
      'Rough winds do shake the darling buds of May,', 'And summer’s lease hath all too short a date;',
      'Sometime too hot the eye of heaven shines,', 'And often is his gold complexion dimm’d;',
      'And every fair from fair sometime declines,', 'By chance or nature’s changing course untrimm’d;',
      'But thy eternal summer shall not fade,', 'Nor lose possession of that fair thou ow’st;',
      'Nor shall Death brag thou wander’st in his shade,', 'When in eternal lines to time thou grow’st:',
      'So long as men can breathe or eyes can see,', 'So long lives this, and this gives life to thee.',
    ],
  },
  {
    title: 'There is no Frigate like a Book', author: 'Emily Dickinson',
    about: 'a book as the cheapest way to travel',
    lines: [
      'There is no frigate like a book', 'To take us lands away,',
      'Nor any coursers like a page', 'Of prancing poetry.',
      'This traverse may the poorest take', 'Without oppress of toll;',
      'How frugal is the chariot', 'That bears a human soul!',
    ],
  },
  {
    title: 'Fire and Ice', author: 'Robert Frost',
    about: 'will the world end in fire or ice',
    lines: [
      'Some say the world will end in fire,', 'Some say in ice.',
      'From what I’ve tasted of desire', 'I hold with those who favor fire.',
      'But if it had to perish twice,', 'I think I know enough of hate',
      'To say that for destruction ice', 'Is also great', 'And would suffice.',
    ],
  },
  {
    title: 'I, Too', author: 'Langston Hughes',
    about: 'tomorrow I’ll be at the table',
    lines: [
      'I, too, sing America.', 'I am the darker brother.',
      'They send me to eat in the kitchen', 'When company comes,',
      'But I laugh,', 'And eat well,', 'And grow strong.',
      'Tomorrow,', 'I’ll be at the table', 'When company comes.',
      'Nobody’ll dare', 'Say to me,', '“Eat in the kitchen,”', 'Then.',
      'Besides,', 'They’ll see how beautiful I am', 'And be ashamed –',
      'I, too, am America.',
    ],
  },
  {
    title: 'If–', author: 'Rudyard Kipling',
    about: 'keeping your head and holding on',
    lines: [
      'If you can keep your head when all about you', 'Are losing theirs and blaming it on you,',
      'If you can trust yourself when all men doubt you,', 'But make allowance for their doubting too;',
      'If you can wait and not be tired by waiting,', 'Or being lied about, don’t deal in lies,',
      'Or being hated, don’t give way to hating,', 'And yet don’t look too good, nor talk too wise:',
      'If you can dream – and not make dreams your master;', 'If you can think – and not make thoughts your aim;',
      'If you can meet with Triumph and Disaster', 'And treat those two impostors just the same;',
      'If you can bear to hear the truth you’ve spoken', 'Twisted by knaves to make a trap for fools,',
      'Or watch the things you gave your life to, broken,', 'And stoop and build ’em up with worn-out tools:',
      'If you can make one heap of all your winnings', 'And risk it on one turn of pitch-and-toss,',
      'And lose, and start again at your beginnings', 'And never breathe a word about your loss;',
      'If you can force your heart and nerve and sinew', 'To serve your turn long after they are gone,',
      'And so hold on when there is nothing in you', 'Except the Will which says to them: “Hold on!”',
      'If you can talk with crowds and keep your virtue,', 'Or walk with Kings – nor lose the common touch,',
      'If neither foes nor loving friends can hurt you,', 'If all men count with you, but none too much;',
      'If you can fill the unforgiving minute', 'With sixty seconds’ worth of distance run,',
      'Yours is the Earth and everything that’s in it,', 'And – which is more – you’ll be a Man, my son!',
    ],
  },
  {
    title: 'Invictus', author: 'William Ernest Henley',
    about: 'the master of my fate',
    lines: [
      'Out of the night that covers me,', 'Black as the pit from pole to pole,',
      'I thank whatever gods may be', 'For my unconquerable soul.',
      'In the fell clutch of circumstance', 'I have not winced nor cried aloud.',
      'Under the bludgeonings of chance', 'My head is bloody, but unbowed.',
      'Beyond this place of wrath and tears', 'Looms but the Horror of the shade,',
      'And yet the menace of the years', 'Finds and shall find me unafraid.',
      'It matters not how strait the gate,', 'How charged with punishments the scroll,',
      'I am the master of my fate,', 'I am the captain of my soul.',
    ],
  },
  {
    title: 'A word is dead', author: 'Emily Dickinson',
    about: 'a word begins to live once it is said',
    lines: ['A word is dead', 'When it is said,', 'Some say.', 'I say it just', 'Begins to live', 'That day.'],
  },
  {
    title: 'A Red, Red Rose', author: 'Robert Burns',
    about: 'love that lasts till the seas go dry',
    lines: [
      'O my Luve is like a red, red rose', 'That’s newly sprung in June;',
      'O my Luve is like the melody', 'That’s sweetly played in tune.',
      'So fair art thou, my bonnie lass,', 'So deep in luve am I;',
      'And I will luve thee still, my dear,', 'Till a’ the seas gang dry.',
      'Till a’ the seas gang dry, my dear,', 'And the rocks melt wi’ the sun;',
      'I will luve thee still, my dear,', 'While the sands o’ life shall run.',
      'And fare thee weel, my only luve!', 'And fare thee weel awhile!',
      'And I will come again, my luve,', 'Though it were ten thousand mile.',
    ],
  },
  {
    title: 'The Pasture', author: 'Robert Frost',
    about: 'an invitation: you come too',
    lines: [
      'I’m going out to clean the pasture spring;', 'I’ll only stop to rake the leaves away',
      '(And wait to watch the water clear, I may):', 'I sha’n’t be gone long. – You come too.',
      'I’m going out to fetch the little calf', 'That’s standing by the mother. It’s so young,',
      'It totters when she licks it with her tongue.', 'I sha’n’t be gone long. – You come too.',
    ],
  },
  { title: "A Dream Within a Dream", author: "Edgar Allan Poe", about: "holding on to what slips away", lines: ["Take this kiss upon the brow!", "And, in parting from you now,", "Thus much let me avow –", "You are not wrong, who deem", "That my days have been a dream;", "Yet if hope has flown away", "In a night, or in a day,", "In a vision, or in none,", "Is it therefore the less gone?", "All that we see or seem", "Is but a dream within a dream.", "I stand amid the roar", "Of a surf-tormented shore,", "And I hold within my hand", "Grains of the golden sand –", "How few! yet how they creep", "Through my fingers to the deep,", "While I weep – while I weep!", "O God! Can I not grasp", "Them with a tighter clasp?", "O God! can I not save", "One from the pitiless wave?", "Is all that we see or seem", "But a dream within a dream?"] },
  { title: "When I Heard the Learn’d Astronomer", author: "Walt Whitman", about: "walking out of the lecture to look at the stars", lines: ["When I heard the learn’d astronomer,", "When the proofs, the figures, were ranged in columns before me,", "When I was shown the charts and diagrams, to add, divide, and measure them,", "When I sitting heard the astronomer where he lectured with much applause in the lecture-room,", "How soon unaccountable I became tired and sick,", "Till rising and gliding out I wander’d off by myself,", "In the mystical moist night-air, and from time to time,", "Look’d up in perfect silence at the stars."] },
  { title: "Ozymandias", author: "Percy Bysshe Shelley", about: "a ruined statue of a forgotten king", lines: ["I met a traveller from an antique land,", "Who said – “Two vast and trunkless legs of stone", "Stand in the desert. Near them, on the sand,", "Half sunk a shattered visage lies, whose frown,", "And wrinkled lip, and sneer of cold command,", "Tell that its sculptor well those passions read", "Which yet survive, stamped on these lifeless things,", "The hand that mocked them, and the heart that fed;", "And on the pedestal, these words appear:", "My name is Ozymandias, King of Kings;", "Look on my Works, ye Mighty, and despair!", "Nothing beside remains. Round the decay", "Of that colossal Wreck, boundless and bare", "The lone and level sands stretch far away.”"] },
  { title: "The Tyger", author: "William Blake", about: "who could make something so fearsome", lines: ["Tyger Tyger, burning bright,", "In the forests of the night;", "What immortal hand or eye,", "Could frame thy fearful symmetry?", "In what distant deeps or skies", "Burnt the fire of thine eyes?", "On what wings dare he aspire?", "What the hand, dare seize the fire?", "And what shoulder, and what art,", "Could twist the sinews of thy heart?", "And when thy heart began to beat,", "What dread hand? and what dread feet?", "What the hammer? what the chain,", "In what furnace was thy brain?", "What the anvil? what dread grasp,", "Dare its deadly terrors clasp?", "When the stars threw down their spears", "And watered heaven with their tears:", "Did he smile his work to see?", "Did he who made the Lamb make thee?", "Tyger Tyger burning bright,", "In the forests of the night:", "What immortal hand or eye,", "Dare frame thy fearful symmetry?"] },
  { title: "How Do I Love Thee? (Sonnet 43)", author: "Elizabeth Barrett Browning", about: "counting the ways of love", lines: ["How do I love thee? Let me count the ways.", "I love thee to the depth and breadth and height", "My soul can reach, when feeling out of sight", "For the ends of being and ideal grace.", "I love thee to the level of every day’s", "Most quiet need, by sun and candle-light.", "I love thee freely, as men strive for right.", "I love thee purely, as they turn from praise.", "I love thee with the passion put to use", "In my old griefs, and with my childhood’s faith.", "I love thee with a love I seemed to lose", "With my lost saints. I love thee with the breath,", "Smiles, tears, of all my life; and, if God choose,", "I shall but love thee better after death."] },
  { title: "Who Has Seen the Wind?", author: "Christina Rossetti", about: "seeing the wind only by what it moves", lines: ["Who has seen the wind?", "Neither I nor you:", "But when the leaves hang trembling,", "The wind is passing through.", "Who has seen the wind?", "Neither you nor I:", "But when the trees bow down their heads,", "The wind is passing by."] },
  { title: "Sympathy", author: "Paul Laurence Dunbar", about: "I know why the caged bird sings", lines: ["I know what the caged bird feels, alas!", "When the sun is bright on the upland slopes;", "When the wind stirs soft through the springing grass,", "And the river flows like a stream of glass;", "When the first bird sings and the first bud opes,", "And the faint perfume from its chalice steals –", "I know what the caged bird feels!", "I know why the caged bird beats his wing", "Till its blood is red on the cruel bars;", "For he must fly back to his perch and cling", "When he fain would be on the bough a-swing;", "And a pain still throbs in the old, old scars", "And they pulse again with a keener sting –", "I know why he beats his wing!", "I know why the caged bird sings, ah me,", "When his wing is bruised and his bosom sore, –", "When he beats his bars and he would be free;", "It is not a carol of joy or glee,", "But a prayer that he sends from his heart’s deep core,", "But a plea, that upward to Heaven he flings –", "I know why the caged bird sings!"] },
  { title: "Acquainted with the Night", author: "Robert Frost", about: "walking alone through the city at night", lines: ["I have been one acquainted with the night.", "I have walked out in rain – and back in rain.", "I have outwalked the furthest city light.", "I have looked down the saddest city lane.", "I have passed by the watchman on his beat", "And dropped my eyes, unwilling to explain.", "I have stood still and stopped the sound of feet", "When far away an interrupted cry", "Came over houses from another street,", "But not to call me back or say good-bye;", "And further still at an unearthly height,", "One luminary clock against the sky", "Proclaimed the time was neither wrong nor right.", "I have been one acquainted with the night."] },
  { title: "Success is counted sweetest", author: "Emily Dickinson", about: "only those who lose know what winning means", lines: ["Success is counted sweetest", "By those who ne’er succeed.", "To comprehend a nectar", "Requires sorest need.", "Not one of all the purple host", "Who took the flag to-day", "Can tell the definition,", "So clear, of victory,", "As he, defeated, dying,", "On whose forbidden ear", "The distant strains of triumph", "Break, agonized and clear!"] },
  { title: "Dream Variations", author: "Langston Hughes", about: "to fling my arms wide in the sun", lines: ["To fling my arms wide", "In some place of the sun,", "To whirl and to dance", "Till the white day is done.", "Then rest at cool evening", "Beneath a tall tree", "While night comes on gently,", "Dark like me –", "That is my dream!", "To fling my arms wide", "In the face of the sun,", "Dance! Whirl! Whirl!", "Till the quick day is done.", "Rest at pale evening…", "A tall, slim tree…", "Night coming tenderly", "Black like me."] },
  { title: "To the Virgins, to Make Much of Time", author: "Robert Herrick", about: "gather ye rosebuds while ye may", lines: ["Gather ye rosebuds while ye may,", "Old Time is still a-flying;", "And this same flower that smiles today", "Tomorrow will be dying.", "The glorious lamp of heaven, the sun,", "The higher he’s a-getting,", "The sooner will his race be run,", "And nearer he’s to setting.", "That age is best which is the first,", "When youth and blood are warmer;", "But being spent, the worse, and worst", "Times still succeed the former.", "Then be not coy, but use your time,", "And while ye may, go marry;", "For having lost but once your prime,", "You may forever tarry."] },
  { title: "Stars", author: "Sara Teasdale", about: "honored to witness so much majesty", lines: ["Alone in the night", "On a dark hill", "With pines around me", "Spicy and still,", "And a heaven full of stars", "Over my head,", "White and topaz", "And misty red;", "Myriads with beating", "Hearts of fire", "That aeons", "Cannot vex or tire;", "Up the dome of heaven", "Like a great hill,", "I watch them marching", "Stately and still,", "And I know that I", "Am honored to be", "Witness", "Of so much majesty."] },
  { title: "Adlestrop", author: "Edward Thomas", about: "one minute at a quiet train stop", lines: ["Yes. I remember Adlestrop –", "The name, because one afternoon", "Of heat the express-train drew up there", "Unwontedly. It was late June.", "The steam hissed. Someone cleared his throat.", "No one left and no one came", "On the bare platform. What I saw", "Was Adlestrop – only the name", "And willows, willow-herb, and grass,", "And meadowsweet, and haycocks dry,", "No whit less still and lonely fair", "Than the high cloudlets in the sky.", "And for that minute a blackbird sang", "Close by, and round him, mistier,", "Farther and farther, all the birds", "Of Oxfordshire and Gloucestershire."] },
  { title: "O Me! O Life!", author: "Walt Whitman", about: "you may contribute a verse", lines: ["O me! O life! of the questions of these recurring,", "Of the endless trains of the faithless, of cities fill’d with the foolish,", "Of myself forever reproaching myself, (for who more foolish than I, and who more faithless?)", "Of eyes that vainly crave the light, of the objects mean, of the struggle ever renew’d,", "Of the poor results of all, of the plodding and sordid crowds I see around me,", "Of the empty and useless years of the rest, with the rest me intertwined,", "The question, O me! so sad, recurring – What good amid these, O me, O life?", "Answer.", "That you are here – that life exists and identity,", "That the powerful play goes on, and you may contribute a verse."] },
  { title: "The Arrow and the Song", author: "Henry Wadsworth Longfellow", about: "a song found again in a friend’s heart", lines: ["I shot an arrow into the air,", "It fell to earth, I knew not where;", "For, so swiftly it flew, the sight", "Could not follow it in its flight.", "I breathed a song into the air,", "It fell to earth, I knew not where;", "For who has sight so keen and strong,", "That it can follow the flight of song?", "Long, long afterward, in an oak", "I found the arrow, still unbroke;", "And the song, from beginning to end,", "I found again in the heart of a friend."] },
  { title: "There Will Come Soft Rains", author: "Sara Teasdale", about: "spring would go on without us", lines: ["There will come soft rains and the smell of the ground,", "And swallows circling with their shimmering sound;", "And frogs in the pools singing at night,", "And wild plum trees in tremulous white;", "Robins will wear their feathery fire,", "Whistling their whims on a low fence-wire;", "And not one will know of the war, not one", "Will care at last when it is done.", "Not one would mind, neither bird nor tree,", "If mankind perished utterly;", "And Spring herself, when she woke at dawn", "Would scarcely know that we were gone."] },
  { title: "When I Have Fears", author: "John Keats", about: "standing alone on the shore of the wide world", lines: ["When I have fears that I may cease to be", "Before my pen has glean’d my teeming brain,", "Before high-piled books, in charactery,", "Hold like rich garners the full ripen’d grain;", "When I behold, upon the night’s starr’d face,", "Huge cloudy symbols of a high romance,", "And think that I may never live to trace", "Their shadows, with the magic hand of chance;", "And when I feel, fair creature of an hour,", "That I shall never look upon thee more,", "Never have relish in the faery power", "Of unreflecting love; – then on the shore", "Of the wide world I stand alone, and think", "Till love and fame to nothingness do sink."] },
  { title: "The Eagle", author: "Alfred, Lord Tennyson", about: "an eagle on a crag, then the dive", lines: ["He clasps the crag with crooked hands;", "Close to the sun in lonely lands,", "Ring’d with the azure world, he stands.", "The wrinkled sea beneath him crawls;", "He watches from his mountain walls,", "And like a thunderbolt he falls."] },
  { title: "When You Are Old", author: "W. B. Yeats", about: "one person loved the pilgrim soul in you", lines: ["When you are old and grey and full of sleep,", "And nodding by the fire, take down this book,", "And slowly read, and dream of the soft look", "Your eyes had once, and of their shadows deep;", "How many loved your moments of glad grace,", "And loved your beauty with love false or true,", "But one man loved the pilgrim soul in you,", "And loved the sorrows of your changing face;", "And bending down beside the glowing bars,", "Murmur, a little sadly, how Love fled", "And paced upon the mountains overhead", "And hid his face amid a crowd of stars."] },
  { title: "He Wishes for the Cloths of Heaven", author: "W. B. Yeats", about: "tread softly because you tread on my dreams", lines: ["Had I the heavens’ embroidered cloths,", "Enwrought with golden and silver light,", "The blue and the dim and the dark cloths", "Of night and light and the half-light,", "I would spread the cloths under your feet:", "But I, being poor, have only my dreams;", "I have spread my dreams under your feet;", "Tread softly because you tread on my dreams."] },
  { title: "Fireflies in the Garden", author: "Robert Frost", about: "fireflies trying to be stars", lines: ["Here come real stars to fill the upper skies,", "And here on earth come emulating flies,", "That though they never equal stars in size,", "(And they were never really stars at heart)", "Achieve at times a very star-like start.", "Only, of course, they can’t sustain the part."] },
  { title: "The Rose Family", author: "Robert Frost", about: "you were always a rose", lines: ["The rose is a rose,", "And was always a rose.", "But the theory now goes", "That the apple’s a rose,", "And the pear is, and so’s", "The plum, I suppose.", "The dear only knows", "What will next prove a rose.", "You, of course, are a rose –", "But were always a rose."] },
  { title: "I never saw a Moor", author: "Emily Dickinson", about: "certain of what you have never seen", lines: ["I never saw a moor,", "I never saw the sea;", "Yet know I how the heather looks,", "And what a wave must be.", "I never spoke with God,", "Nor visited in heaven;", "Yet certain am I of the spot", "As if the chart were given."] },
  { title: "I’ll tell you how the Sun rose", author: "Emily Dickinson", about: "a sunrise, a ribbon at a time", lines: ["I’ll tell you how the sun rose, –", "A ribbon at a time.", "The steeples swam in amethyst,", "The news like squirrels ran.", "The hills untied their bonnets,", "The bobolinks begun.", "Then I said softly to myself,", "“That must have been the sun!”", "But how he set, I know not.", "There seemed a purple stile", "Which little yellow boys and girls", "Were climbing all the while", "Till when they reached the other side,", "A dominie in gray", "Put gently up the evening bars,", "And led the flock away."] },
  { title: "April Rain Song", author: "Langston Hughes", about: "let the rain kiss you", lines: ["Let the rain kiss you.", "Let the rain beat upon your head with silver liquid drops.", "Let the rain sing you a lullaby.", "The rain makes still pools on the sidewalk.", "The rain makes running pools in the gutter.", "The rain plays a little sleep-song on our roof at night –", "And I love the rain."] },
  { title: "Youth", author: "Langston Hughes", about: "we have tomorrow bright before us", lines: ["We have tomorrow", "Bright before us", "Like a flame.", "Yesterday", "A night-gone thing,", "A sun-down name.", "And dawn-today", "Broad arch above the road we came.", "We march!"] },
  { title: "My People", author: "Langston Hughes", about: "the beauty of my people", lines: ["The night is beautiful,", "So the faces of my people.", "The stars are beautiful,", "So the eyes of my people.", "Beautiful, also, is the sun.", "Beautiful, also, are the souls of my people."] },
  { title: "The Coin", author: "Sara Teasdale", about: "a memory no thief can take", lines: ["Into my heart’s treasury", "I slipped a coin", "That time cannot take", "Nor a thief purloin, –", "Oh better than the minting", "Of a gold-crowned king", "Is the safe-kept memory", "Of a lovely thing."] },
  { title: "Recuerdo", author: "Edna St. Vincent Millay", about: "riding the ferry all night with a friend", lines: ["We were very tired, we were very merry –", "We had gone back and forth all night on the ferry.", "It was bare and bright, and smelled like a stable –", "But we looked into a fire, we leaned across a table,", "We lay on a hill-top underneath the moon;", "And the whistles kept blowing, and the dawn came soon.", "We were very tired, we were very merry –", "We had gone back and forth all night on the ferry;", "And you ate an apple, and I ate a pear,", "From a dozen of each we had bought somewhere;", "And the sky went wan, and the wind came cold,", "And the sun rose dripping, a bucketful of gold.", "We were very tired, we were very merry,", "We had gone back and forth all night on the ferry.", "We hailed, “Good morrow, mother!” to a shawl-covered head,", "And bought a morning paper, which neither of us read;", "And she wept, “God bless you!” for the apples and pears,", "And we gave her all our money but our subway fares."] },
  { title: "My Heart Leaps Up", author: "William Wordsworth", about: "a rainbow, now and always", lines: ["My heart leaps up when I behold", "A rainbow in the sky:", "So was it when my life began;", "So is it now I am a man;", "So be it when I shall grow old,", "Or let me die!", "The Child is father of the Man;", "And I could wish my days to be", "Bound each to each by natural piety."] },
  { title: "Composed upon Westminster Bridge", author: "William Wordsworth", about: "a whole city still and beautiful at dawn", lines: ["Earth has not anything to show more fair:", "Dull would he be of soul who could pass by", "A sight so touching in its majesty:", "This City now doth, like a garment, wear", "The beauty of the morning; silent, bare,", "Ships, towers, domes, theatres, and temples lie", "Open unto the fields, and to the sky;", "All bright and glittering in the smokeless air.", "Never did sun more beautifully steep", "In his first splendour, valley, rock, or hill;", "Ne’er saw I, never felt, a calm so deep!", "The river glideth at his own sweet will:", "Dear God! the very houses seem asleep;", "And all that mighty heart is lying still!"] },
  { title: "Auguries of Innocence (opening lines)", author: "William Blake", about: "a world in a grain of sand", lines: ["To see a World in a Grain of Sand", "And a Heaven in a Wild Flower,", "Hold Infinity in the palm of your hand", "And Eternity in an hour."] },
  { title: "Sonnet 116", author: "William Shakespeare", about: "love is an ever-fixed mark", lines: ["Let me not to the marriage of true minds", "Admit impediments. Love is not love", "Which alters when it alteration finds,", "Or bends with the remover to remove:", "O no! it is an ever-fixed mark", "That looks on tempests and is never shaken;", "It is the star to every wand’ring bark,", "Whose worth’s unknown, although his height be taken.", "Love’s not Time’s fool, though rosy lips and cheeks", "Within his bending sickle’s compass come;", "Love alters not with his brief hours and weeks,", "But bears it out even to the edge of doom.", "If this be error and upon me proved,", "I never writ, nor no man ever loved."] },
  { title: "A Birthday", author: "Christina Rossetti", about: "my heart is like a singing bird", lines: ["My heart is like a singing bird", "Whose nest is in a water’d shoot;", "My heart is like an apple-tree", "Whose boughs are bent with thickset fruit;", "My heart is like a rainbow shell", "That paddles in a halcyon sea;", "My heart is gladder than all these", "Because my love is come to me.", "Raise me a dais of silk and down;", "Hang it with vair and purple dyes;", "Carve it in doves and pomegranates,", "And peacocks with a hundred eyes;", "Work it in gold and silver grapes,", "In leaves and silver fleurs-de-lys;", "Because the birthday of my life", "Is come, my love is come to me."] },
  { title: "A Noiseless Patient Spider", author: "Walt Whitman", about: "a soul casting threads to connect", lines: ["A noiseless patient spider,", "I mark’d where on a little promontory it stood isolated,", "Mark’d how to explore the vacant vast surrounding,", "It launch’d forth filament, filament, filament, out of itself,", "Ever unreeling them, ever tirelessly speeding them.", "And you O my soul where you stand,", "Surrounded, detached, in measureless oceans of space,", "Ceaselessly musing, venturing, throwing, seeking the spheres to connect them,", "Till the bridge you will need be form’d, till the ductile anchor hold,", "Till the gossamer thread you fling catch somewhere, O my soul."] },
  { title: "Concord Hymn", author: "Ralph Waldo Emerson", about: "the shot heard round the world", lines: ["By the rude bridge that arched the flood,", "Their flag to April’s breeze unfurled,", "Here once the embattled farmers stood", "And fired the shot heard round the world.", "The foe long since in silence slept;", "Alike the conqueror silent sleeps;", "And Time the ruined bridge has swept", "Down the dark stream which seaward creeps.", "On this green bank, by this soft stream,", "We set to-day a votive stone;", "That memory may their deed redeem,", "When, like our sires, our sons are gone.", "Spirit, that made those heroes dare", "To die, and leave their children free,", "Bid Time and Nature gently spare", "The shaft we raise to them and thee."] },
  { title: "She Walks in Beauty", author: "Lord Byron", about: "beauty like a starry night", lines: ["She walks in beauty, like the night", "Of cloudless climes and starry skies;", "And all that’s best of dark and bright", "Meet in her aspect and her eyes;", "Thus mellowed to that tender light", "Which heaven to gaudy day denies.", "One shade the more, one ray the less,", "Had half impaired the nameless grace", "Which waves in every raven tress,", "Or softly lightens o’er her face;", "Where thoughts serenely sweet express,", "How pure, how dear their dwelling-place.", "And on that cheek, and o’er that brow,", "So soft, so calm, yet eloquent,", "The smiles that win, the tints that glow,", "But tell of days in goodness spent,", "A mind at peace with all below,", "A heart whose love is innocent!"] },
  { title: "A Patch of Old Snow", author: "Robert Frost", about: "old snow like yesterday’s newspaper", lines: ["There’s a patch of old snow in a corner", "That I should have guessed", "Was a blow-away paper the rain", "Had brought to rest.", "It is speckled with grime as if", "Small print overspread it,", "The news of a day I’ve forgotten –", "If I ever read it."] },
  { title: "Poem", author: "Langston Hughes", about: "I loved my friend", lines: ["I loved my friend.", "He went away from me.", "There’s nothing more to say.", "The poem ends,", "Soft as it began –", "I loved my friend."] },
  { title: "Jabberwocky", author: "Lewis Carroll", about: "a nonsense hero slays the Jabberwock", lines: ["’Twas brillig, and the slithy toves", "Did gyre and gimble in the wabe:", "All mimsy were the borogoves,", "And the mome raths outgrabe.", "“Beware the Jabberwock, my son!", "The jaws that bite, the claws that catch!", "Beware the Jubjub bird, and shun", "The frumious Bandersnatch!”", "He took his vorpal sword in hand;", "Long time the manxome foe he sought –", "So rested he by the Tumtum tree", "And stood awhile in thought.", "And, as in uffish thought he stood,", "The Jabberwock, with eyes of flame,", "Came whiffling through the tulgey wood,", "And burbled as it came!", "One, two! One, two! And through and through", "The vorpal blade went snicker-snack!", "He left it dead, and with its head", "He went galumphing back.", "“And hast thou slain the Jabberwock?", "Come to my arms, my beamish boy!", "O frabjous day! Callooh! Callay!”", "He chortled in his joy.", "’Twas brillig, and the slithy toves", "Did gyre and gimble in the wabe:", "All mimsy were the borogoves,", "And the mome raths outgrabe."] },
  { title: "Pippa’s Song", author: "Robert Browning", about: "morning’s at seven; all’s right with the world", lines: ["The year’s at the spring,", "And day’s at the morn;", "Morning’s at seven;", "The hill-side’s dew-pearled;", "The lark’s on the wing;", "The snail’s on the thorn;", "God’s in His heaven –", "All’s right with the world!"] },
  { title: "Song of the Open Road (opening lines)", author: "Walt Whitman", about: "afoot and light-hearted on the open road", lines: ["Afoot and light-hearted I take to the open road,", "Healthy, free, the world before me,", "The long brown path before me leading wherever I choose.", "Henceforth I ask not good-fortune, I myself am good-fortune,", "Henceforth I whimper no more, postpone no more, need nothing,", "Done with indoor complaints, libraries, querulous criticisms,", "Strong and content I travel the open road."] },
  { title: "The Darkling Thrush", author: "Thomas Hardy", season: [12, 1], about: "a thrush singing hope at the bleak end of the year", lines: ["I leant upon a coppice gate", "When Frost was spectre-grey,", "And Winter’s dregs made desolate", "The weakening eye of day.", "The tangled bine-stems scored the sky", "Like strings of broken lyres,", "And all mankind that haunted nigh", "Had sought their household fires.", "The land’s sharp features seemed to be", "The Century’s corpse outleant,", "His crypt the cloudy canopy,", "The wind his death-lament.", "The ancient pulse of germ and birth", "Was shrunken hard and dry,", "And every spirit upon earth", "Seemed fervourless as I.", "At once a voice arose among", "The bleak twigs overhead", "In a full-hearted evensong", "Of joy illimited;", "An aged thrush, frail, gaunt, and small,", "In blast-beruffled plume,", "Had chosen thus to fling his soul", "Upon the growing gloom.", "So little cause for carolings", "Of such ecstatic sound", "Was written on terrestrial things", "Afar or nigh around,", "That I could think there trembled through", "His happy good-night air", "Some blessed Hope, whereof he knew", "And I was unaware."] },
  { title: "Ring Out, Wild Bells (from In Memoriam)", author: "Alfred, Lord Tennyson", season: [12, 1], about: "ring out the old, ring in the new", lines: ["Ring out, wild bells, to the wild sky,", "The flying cloud, the frosty light:", "The year is dying in the night;", "Ring out, wild bells, and let him die.", "Ring out the old, ring in the new,", "Ring, happy bells, across the snow:", "The year is going, let him go;", "Ring out the false, ring in the true.", "Ring out the grief that saps the mind", "For those that here we see no more;", "Ring out the feud of rich and poor,", "Ring in redress to all mankind."] },
  { title: "Trees", author: "Joyce Kilmer", about: "only God can make a tree", lines: ["I think that I shall never see", "A poem lovely as a tree.", "A tree whose hungry mouth is prest", "Against the earth’s sweet flowing breast;", "A tree that looks at God all day,", "And lifts her leafy arms to pray;", "A tree that may in Summer wear", "A nest of robins in her hair;", "Upon whose bosom snow has lain;", "Who intimately lives with rain.", "Poems are made by fools like me,", "But only God can make a tree."] },
  { title: "Sea Fever", author: "John Masefield", about: "I must go down to the seas again", lines: ["I must go down to the seas again, to the lonely sea and the sky,", "And all I ask is a tall ship and a star to steer her by;", "And the wheel’s kick and the wind’s song and the white sail’s shaking,", "And a grey mist on the sea’s face, and a grey dawn breaking.", "I must go down to the seas again, for the call of the running tide", "Is a wild call and a clear call that may not be denied;", "And all I ask is a windy day with the white clouds flying,", "And the flung spray and the blown spume, and the sea-gulls crying.", "I must go down to the seas again, to the vagrant gypsy life,", "To the gull’s way and the whale’s way where the wind’s like a whetted knife;", "And all I ask is a merry yarn from a laughing fellow-rover,", "And quiet sleep and a sweet dream when the long trick’s over."] },
  { title: "Leisure", author: "W. H. Davies", about: "no time to stand and stare", lines: ["What is this life if, full of care,", "We have no time to stand and stare.", "No time to stand beneath the boughs", "And stare as long as sheep or cows.", "No time to see, when woods we pass,", "Where squirrels hide their nuts in grass.", "No time to see, in broad daylight,", "Streams full of stars, like skies at night.", "No time to turn at Beauty’s glance,", "And watch her feet, how they can dance.", "No time to wait till her mouth can", "Enrich that smile her eyes began.", "A poor life this if, full of care,", "We have no time to stand and stare."] },
  { title: "Loveliest of Trees", author: "A. E. Housman", about: "go see the cherry blossoms while you can", lines: ["Loveliest of trees, the cherry now", "Is hung with bloom along the bough,", "And stands about the woodland ride", "Wearing white for Eastertide.", "Now, of my threescore years and ten,", "Twenty will not come again,", "And take from seventy springs a score,", "It only leaves me fifty more.", "And since to look at things in bloom", "Fifty springs are little room,", "About the woodlands I will go", "To see the cherry hung with snow."] },
];

const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z]/g, '');

// The poem used longest ago (never-used first). History entries look like
// "Title: about". Seasonal poems only appear in their months, and go first
// while they're in season and unused.
export function nextBankPoem(recent = [], date = new Date()) {
  const month = date.getUTCMonth() + 1;
  const ok = POEMS.filter((p) => !p.season || p.season.includes(month));
  const lastUsed = (p) => {
    for (let i = recent.length - 1; i >= 0; i--) if (norm(String(recent[i]).split(':')[0]) === norm(p.title)) return i;
    return -1;
  };
  const fresh = ok.filter((p) => lastUsed(p) < 0);
  const pick = fresh.find((p) => p.season) || fresh[0] || [...ok].sort((a, b) => lastUsed(a) - lastUsed(b))[0];
  return pick ? { title: pick.title, author: pick.author, form: 'poem', about: pick.about, lines: pick.lines, bank: true } : null;
}

// Dashes are pauses on the page; read them as commas.
export const spokenLine = (l) => String(l).replace(/\s*[–—]\s*/g, ', ').replace(/,\s*([,.!?;:])/g, '$1').replace(/,\s*$/, ',');

// A famous poem for the morning show. Pass the day number (one poem a day);
// seasonal poems only appear in their months.
export function famousPoem(n, date = new Date()) {
  const month = date.getUTCMonth() + 1;
  const pool = POEMS.filter((p) => !p.season || p.season.includes(month));
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const step = [11, 13, 17, 19, 23, 29].find((k) => gcd(k, pool.length) === 1); // visits every poem before repeating
  const p = pool[((n * step) % pool.length + pool.length) % pool.length];
  return { title: p.title, author: p.author, lines: p.lines, about: p.about };
}
