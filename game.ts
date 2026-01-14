// Game logic and state management
export interface GameState {
  id: string;
  isActive: boolean;
  calledNumbers: number[];
  currentNumber: number | null;
  winners: PlayerWin[];
  startTime: Date | null;
  endTime: Date | null;
  maxPlayers: number;
  stakeOptions: number[];
  gameType: '75ball' | '90ball' | '30ball' | '50ball' | 'pattern' | 'coverall';
}

export interface Player {
  id: string;
  name: string;
  phone: string;
  stake: number;
  gameType: string;
  boardId: number;
  payment: number;
  balance: number;
  markedNumbers: number[];
  hasWon: boolean;
  winPattern: string | null;
  winAmount: number;
  joinedAt: Date;
  lastActive: Date;
  isOnline: boolean;
}

export interface PlayerWin {
  playerId: string;
  playerName: string;
  pattern: string;
  amount: number;
  winTime: Date;
}

export class BingoGame {
  public state: GameState;
  public players: Map<string, Player>;
  private callInterval: number | null = null;

  constructor(gameType: string = '75ball') {
    this.state = {
      id: `game_${Date.now()}`,
      isActive: false,
      calledNumbers: [],
      currentNumber: null,
      winners: [],
      startTime: null,
      endTime: null,
      maxPlayers: 100,
      stakeOptions: [25, 50, 100, 200, 500, 1000, 2000, 5000],
      gameType: gameType as any
    };
    
    this.players = new Map();
  }

  addPlayer(player: Player): boolean {
    if (this.players.size >= this.state.maxPlayers) {
      return false;
    }
    
    this.players.set(player.id, player);
    return true;
  }

  removePlayer(playerId: string): boolean {
    return this.players.delete(playerId);
  }

  updatePlayerStatus(playerId: string, isOnline: boolean): void {
    const player = this.players.get(playerId);
    if (player) {
      player.isOnline = isOnline;
      player.lastActive = new Date();
    }
  }

  startGame(): boolean {
    if (this.state.isActive) return false;
    
    this.state.isActive = true;
    this.state.startTime = new Date();
    this.state.calledNumbers = [];
    this.state.currentNumber = null;
    this.state.winners = [];
    
    // Reset player win status
    this.players.forEach(player => {
      player.hasWon = false;
      player.winPattern = null;
      player.markedNumbers = [];
    });
    
    return true;
  }

  stopGame(): void {
    this.state.isActive = false;
    this.state.endTime = new Date();
    
    if (this.callInterval) {
      clearInterval(this.callInterval);
      this.callInterval = null;
    }
  }

  callNumber(): number | null {
    if (!this.state.isActive) return null;
    
    const maxNumber = this.getMaxNumberForGameType();
    const availableNumbers = Array.from(
      { length: maxNumber },
      (_, i) => i + 1
    ).filter(n => !this.state.calledNumbers.includes(n));
    
    if (availableNumbers.length === 0) return null;
    
    const randomIndex = Math.floor(Math.random() * availableNumbers.length);
    const number = availableNumbers[randomIndex];
    
    this.state.calledNumbers.push(number);
    this.state.currentNumber = number;
    
    // Check for winners
    this.checkWinners();
    
    return number;
  }

  startAutoCalling(interval: number = 7000): void {
    if (this.callInterval) {
      clearInterval(this.callInterval);
    }
    
    this.callInterval = setInterval(() => {
      if (this.state.isActive) {
        this.callNumber();
      }
    }, interval);
  }

  markNumber(playerId: string, number: number): boolean {
    const player = this.players.get(playerId);
    if (!player || !this.state.isActive) return false;
    
    if (!player.markedNumbers.includes(number)) {
      player.markedNumbers.push(number);
    }
    
    return true;
  }

  checkWinners(): void {
    if (!this.state.isActive) return;
    
    this.players.forEach(player => {
      if (player.hasWon) return;
      
      const winPattern = this.checkWinPattern(player);
      if (winPattern) {
        player.hasWon = true;
        player.winPattern = winPattern;
        player.winAmount = this.calculateWinAmount(player.stake);
        
        this.state.winners.push({
          playerId: player.id,
          playerName: player.name,
          pattern: winPattern,
          amount: player.winAmount,
          winTime: new Date()
        });
      }
    });
  }

  checkWinPattern(player: Player): string | null {
    const markedSet = new Set(player.markedNumbers);
    const calledSet = new Set(this.state.calledNumbers);
    
    // Simple pattern checking - in real implementation, check specific patterns
    switch (this.state.gameType) {
      case '75ball':
      case '50ball':
        // Check for 5 in a row, column, diagonal, or full house
        break;
      case '90ball':
        // Check for 1 line, 2 lines, or full house
        break;
      case '30ball':
        // Check for full house
        if (markedSet.size >= 9) return 'full-house';
        break;
      case 'pattern':
        // Check specific patterns
        break;
      case 'coverall':
        // Check for full board (45 numbers)
        if (markedSet.size >= 45) return 'full-board';
        break;
    }
    
    return null;
  }

  calculateWinAmount(stake: number): number {
    const playerCount = Array.from(this.players.values())
      .filter(p => p.stake === stake)
      .length;
    
    const baseAmount = stake * playerCount * 0.8; // 80% payout
    const serviceCharge = baseAmount * 0.03; // 3% service charge
    return Math.floor(baseAmount - serviceCharge);
  }

  getPlayerStats() {
    const totalPayment = Array.from(this.players.values())
      .reduce((sum, player) => sum + player.payment, 0);
    
    const totalWon = Array.from(this.players.values())
      .reduce((sum, player) => sum + (player.hasWon ? player.winAmount : 0), 0);
    
    const onlinePlayers = Array.from(this.players.values())
      .filter(p => p.isOnline).length;
    
    return {
      totalPlayers: this.players.size,
      onlinePlayers,
      totalPayment,
      totalWon,
      winnersCount: this.state.winners.length,
      calledNumbersCount: this.state.calledNumbers.length
    };
  }

  private getMaxNumberForGameType(): number {
    switch (this.state.gameType) {
      case '75ball': return 75;
      case '90ball': return 90;
      case '30ball': return 30;
      case '50ball': return 50;
      case 'pattern': return 75;
      case 'coverall': return 90;
      default: return 75;
    }
  }
}