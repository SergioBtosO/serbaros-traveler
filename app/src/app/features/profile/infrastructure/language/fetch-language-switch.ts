import { LanguageSwitch } from '../../application/language-ports';
import { EnvironmentFlag } from '../environment/environment-flag';

/** `languagesEnabled`: el despliegue ofrece elegir idioma (`LANGUAGES_ENABLED`). */
export class FetchLanguageSwitch extends LanguageSwitch {
  private readonly flag = new EnvironmentFlag('languagesEnabled');

  enabled(): Promise<boolean | null> {
    return this.flag.enabled();
  }
}
