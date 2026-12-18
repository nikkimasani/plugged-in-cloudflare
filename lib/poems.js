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

// A famous poem for this edition: n is day*2 (+1 for the evening), so the
// morning and drive-home shows get different poems, and seasonal ones only in season.
export function famousPoem(n, date = new Date()) {
  const month = date.getUTCMonth() + 1;
  const pool = POEMS.filter((p) => !p.season || p.season.includes(month));
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const step = [11, 13, 17, 19, 23, 29].find((k) => gcd(k, pool.length) === 1); // visits every poem before repeating
  const p = pool[((n * step) % pool.length + pool.length) % pool.length];
  return { title: p.title, author: p.author, lines: p.lines, about: p.about };
}
